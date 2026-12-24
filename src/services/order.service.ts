import { Types } from "mongoose";
import {
  BranchStock,
  Customer,
  CustomerCreditEntry,
  Discount,
  InstallmentPlan,
  Order,
  OrderDraft,
  Product,
  ProductCategory,
  ProductUnit,
  Shift,
  Table,
  type IOrderLineSnapshot,
} from "@/models";
import { HttpError, type TenantContext } from "@/lib/tenant";
import { calculateDiscountMinor, toMinor } from "@/lib/money";
import { runWithOptionalTransaction, sessionOpts } from "@/lib/transactions";
import {
  applyBranchStockMovement,
  generateNextSequenceCode,
} from "@/services/inventory.service";
import {
  buildInstallmentSchedule,
  recordCustomerCreditSale,
} from "@/services/customer.service";
import { emitFinancialEvent } from "@/services/financial-event.service";
import { writeAuditLog } from "@/services/audit.service";
import type { InstallmentFrequency, OrderType, PaymentMethod } from "@/types";

export interface CartItemInput {
  productId: string;
  variationId?: string | null;
  quantity: number;
}

/**
 * Server-side cart validation & monetary calculation.
 * Never trusts browser-calculated prices, discounts, or totals.
 */
export async function validateAndPriceCart(params: {
  organizationId: string;
  branchId: string;
  items: CartItemInput[];
  discountId?: string | null;
  checkStock: boolean;
}) {
  const orgObjId = new Types.ObjectId(params.organizationId);
  const branchObjId = new Types.ObjectId(params.branchId);

  if (!params.items || params.items.length === 0) {
    throw new HttpError(400, "Cart cannot be empty.", "EMPTY_CART");
  }

  const merged = new Map<string, CartItemInput>();
  for (const item of params.items) {
    if (!Types.ObjectId.isValid(item.productId)) {
      throw new HttpError(400, "Invalid product in cart.", "INVALID_PRODUCT");
    }
    const key = `${item.productId}::${item.variationId || "SIMPLE"}`;
    const prev = merged.get(key);
    if (prev) {
      prev.quantity += item.quantity;
    } else {
      merged.set(key, {
        productId: item.productId,
        variationId: item.variationId || null,
        quantity: item.quantity,
      });
    }
  }

  const normalizedItems = Array.from(merged.values());
  const productIds = Array.from(
    new Set(normalizedItems.map((i) => i.productId))
  ).map((id) => new Types.ObjectId(id));

  const [products, categories, units, stocks] = await Promise.all([
    Product.find({ _id: { $in: productIds }, organizationId: orgObjId }).lean(),
    ProductCategory.find({ organizationId: orgObjId }).select("_id name").lean(),
    ProductUnit.find({ organizationId: orgObjId }).select("_id symbol").lean(),
    BranchStock.find({
      organizationId: orgObjId,
      branchId: branchObjId,
      productId: { $in: productIds },
    }).lean(),
  ]);

  const productMap = new Map(products.map((p) => [p._id.toString(), p]));
  const catMap = new Map(categories.map((c) => [c._id.toString(), c.name]));
  const unitMap = new Map(units.map((u) => [u._id.toString(), u.symbol]));
  const stockMap = new Map(
    stocks.map((s) => [
      `${s.productId.toString()}::${
        s.variationId ? s.variationId.toString() : "SIMPLE"
      }`,
      s.quantity,
    ])
  );

  const snapshots: IOrderLineSnapshot[] = [];
  let subtotalMinor = 0;
  let itemCount = 0;

  for (const line of normalizedItems) {
    const product = productMap.get(line.productId);
    if (!product || product.status !== "ACTIVE") {
      throw new HttpError(
        400,
        "One or more products are unavailable or inactive.",
        "PRODUCT_UNAVAILABLE"
      );
    }

    let variationId: Types.ObjectId | null = null;
    let variationName: string | null = null;
    let sku = product.sku;
    let unitPriceMinor = product.salePriceMinor;
    let purchasePriceMinor = product.purchasePriceMinor;
    let unitSymbol = unitMap.get(product.unitId.toString()) ?? "pcs";

    if (product.hasVariations) {
      if (!line.variationId) {
        throw new HttpError(
          400,
          `Please select a variation for "${product.name}".`,
          "VARIATION_REQUIRED"
        );
      }
      const variation = product.variations.find(
        (v) => v._id.toString() === line.variationId
      );
      if (!variation || variation.status !== "ACTIVE") {
        throw new HttpError(
          400,
          `Selected variation for "${product.name}" is unavailable.`,
          "VARIATION_UNAVAILABLE"
        );
      }
      variationId = variation._id;
      variationName = variation.name;
      sku = variation.sku;
      unitPriceMinor = variation.salePriceMinor;
      purchasePriceMinor = variation.purchasePriceMinor;
      if (variation.unitId) {
        unitSymbol = unitMap.get(variation.unitId.toString()) ?? unitSymbol;
      }
    }

    if (params.checkStock) {
      const stockKey = `${product._id.toString()}::${
        variationId ? variationId.toString() : "SIMPLE"
      }`;
      const available = stockMap.get(stockKey) ?? 0;
      if (available < line.quantity) {
        throw new HttpError(
          409,
          `Insufficient stock for "${product.name}${
            variationName ? ` (${variationName})` : ""
          }". Available: ${available}, requested: ${line.quantity}.`,
          "INSUFFICIENT_STOCK"
        );
      }
    }

    const lineTotalMinor = unitPriceMinor * line.quantity;
    subtotalMinor += lineTotalMinor;
    itemCount += line.quantity;

    snapshots.push({
      productId: product._id,
      productName: product.name,
      variationId,
      variationName,
      sku,
      categoryId: product.categoryId,
      categoryName: catMap.get(product.categoryId.toString()) ?? "General",
      unitSymbol,
      quantity: line.quantity,
      unitPriceMinor,
      purchasePriceMinor,
      lineTotalMinor,
    });
  }

  let discountId: Types.ObjectId | null = null;
  let discountName: string | null = null;
  let discountAmountMinor = 0;

  if (params.discountId) {
    if (!Types.ObjectId.isValid(params.discountId)) {
      throw new HttpError(400, "Invalid discount selected.", "INVALID_DISCOUNT");
    }
    const discount = await Discount.findOne({
      _id: new Types.ObjectId(params.discountId),
      organizationId: orgObjId,
      status: "ACTIVE",
    }).lean();

    if (!discount) {
      throw new HttpError(
        400,
        "Selected discount is no longer active.",
        "DISCOUNT_INACTIVE"
      );
    }

    const now = new Date();
    if (discount.startDate && now < new Date(discount.startDate)) {
      throw new HttpError(
        400,
        `Discount "${discount.name}" has not started yet.`,
        "DISCOUNT_NOT_STARTED"
      );
    }
    if (discount.endDate && now > new Date(discount.endDate)) {
      throw new HttpError(
        400,
        `Discount "${discount.name}" has expired.`,
        "DISCOUNT_EXPIRED"
      );
    }
    if (subtotalMinor < discount.minOrderAmountMinor) {
      throw new HttpError(
        400,
        `Discount "${discount.name}" requires a minimum order amount of ${(
          discount.minOrderAmountMinor / 100
        ).toLocaleString()}.`,
        "DISCOUNT_MIN_NOT_MET"
      );
    }

    discountId = discount._id;
    discountName = discount.name;
    discountAmountMinor = calculateDiscountMinor(
      subtotalMinor,
      discount.type,
      discount.value
    );
  }

  const totalMinor = Math.max(0, subtotalMinor - discountAmountMinor);

  return {
    snapshots,
    itemCount,
    subtotalMinor,
    discountId,
    discountName,
    discountAmountMinor,
    totalMinor,
  };
}

export async function createOrderDraft(
  ctx: TenantContext,
  input: {
    branchId: string;
    orderType: OrderType;
    tableId?: string | null;
    discountId?: string | null;
    notes?: string;
    items: CartItemInput[];
  }
) {
  if (!ctx.organization.allowedOrderTypes.includes(input.orderType)) {
    throw new HttpError(
      400,
      `Order type "${input.orderType}" is not enabled for this organization.`,
      "ORDER_TYPE_DISABLED"
    );
  }

  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const branchObjId = new Types.ObjectId(input.branchId);

  const priced = await validateAndPriceCart({
    organizationId: ctx.organizationId,
    branchId: input.branchId,
    items: input.items,
    discountId: input.discountId,
    checkStock: true,
  });

  const activeShift = await Shift.findOne({
    organizationId: orgObjId,
    branchId: branchObjId,
    status: "OPEN",
  })
    .select("_id")
    .lean();

  let tableDoc: { _id: Types.ObjectId; tableNumber: string } | null = null;
  if (input.orderType === "DINE_IN" && input.tableId) {
    if (!Types.ObjectId.isValid(input.tableId)) {
      throw new HttpError(400, "Invalid table selection.", "INVALID_TABLE");
    }
    const foundTable = await Table.findOne({
      _id: new Types.ObjectId(input.tableId),
      organizationId: orgObjId,
      branchId: branchObjId,
      status: "ACTIVE",
    }).lean();
    if (!foundTable) {
      throw new HttpError(404, "Selected table not found in this branch.", "TABLE_NOT_FOUND");
    }
    if (foundTable.occupancyStatus === "OCCUPIED" && foundTable.activeDraftId) {
      throw new HttpError(
        409,
        `Table ${foundTable.tableNumber} already has an active draft. Open and update the existing draft instead.`,
        "TABLE_OCCUPIED"
      );
    }
    tableDoc = { _id: foundTable._id, tableNumber: foundTable.tableNumber };
  }

  const count = await OrderDraft.countDocuments({ organizationId: orgObjId });
  const draftNumber = await generateNextSequenceCode("DRF", count);

  const draft = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const [created] = await OrderDraft.create(
      [
        {
          organizationId: orgObjId,
          branchId: branchObjId,
          shiftId: activeShift?._id ?? null,
          draftNumber,
          tableId: tableDoc?._id ?? null,
          tableNumber: tableDoc?.tableNumber ?? null,
          orderType: input.orderType,
          source: "POS",
          items: priced.snapshots,
          discountId: priced.discountId,
          discountName: priced.discountName,
          subtotalMinor: priced.subtotalMinor,
          discountAmountMinor: priced.discountAmountMinor,
          totalMinor: priced.totalMinor,
          notes: input.notes || "",
          status: "ACTIVE",
          createdBy: new Types.ObjectId(ctx.user.id),
          createdByName: ctx.user.name,
        },
      ],
      opts
    );

    if (tableDoc) {
      const updatedTable = await Table.findOneAndUpdate(
        {
          _id: tableDoc._id,
          organizationId: orgObjId,
          occupancyStatus: "AVAILABLE",
        },
        {
          $set: {
            occupancyStatus: "OCCUPIED",
            activeDraftId: created._id,
          },
        },
        { new: true, ...opts }
      );
      if (!updatedTable) {
        throw new HttpError(
          409,
          `Table ${tableDoc.tableNumber} was just occupied by another draft.`,
          "TABLE_OCCUPIED"
        );
      }
    }

    return created;
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: input.branchId,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "DRAFT_CREATED",
    entityType: "OrderDraft",
    entityId: draft._id.toString(),
    summary: `${ctx.user.name} saved draft ${draft.draftNumber}${
      draft.tableNumber ? ` (Table ${draft.tableNumber})` : ""
    }.`,
  });

  return draft;
}

export async function updateOrderDraft(
  ctx: TenantContext,
  draftId: string,
  input: {
    orderType?: OrderType;
    tableId?: string | null;
    discountId?: string | null;
    notes?: string;
    items: CartItemInput[];
  }
) {
  if (!Types.ObjectId.isValid(draftId)) {
    throw new HttpError(400, "Invalid draft ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const existing = await OrderDraft.findOne({
    _id: new Types.ObjectId(draftId),
    organizationId: orgObjId,
    status: "ACTIVE",
  });
  if (!existing) {
    throw new HttpError(404, "Active draft not found.", "NOT_FOUND");
  }

  const priced = await validateAndPriceCart({
    organizationId: ctx.organizationId,
    branchId: existing.branchId.toString(),
    items: input.items,
    discountId: input.discountId ?? null,
    checkStock: true,
  });

  existing.items = priced.snapshots;
  existing.discountId = priced.discountId;
  existing.discountName = priced.discountName;
  existing.subtotalMinor = priced.subtotalMinor;
  existing.discountAmountMinor = priced.discountAmountMinor;
  existing.totalMinor = priced.totalMinor;
  if (input.orderType) existing.orderType = input.orderType;
  if (input.notes !== undefined) existing.notes = input.notes;

  await existing.save();
  return existing;
}

export async function cancelOrderDraft(ctx: TenantContext, draftId: string) {
  if (!Types.ObjectId.isValid(draftId)) {
    throw new HttpError(400, "Invalid draft ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);

  const cancelled = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const draft = await OrderDraft.findOneAndUpdate(
      {
        _id: new Types.ObjectId(draftId),
        organizationId: orgObjId,
        status: "ACTIVE",
      },
      { $set: { status: "CANCELLED" } },
      { new: true, ...opts }
    );

    if (!draft) {
      throw new HttpError(404, "Active draft not found.", "NOT_FOUND");
    }

    if (draft.tableId) {
      await Table.findOneAndUpdate(
        {
          _id: draft.tableId,
          organizationId: orgObjId,
          activeDraftId: draft._id,
        },
        { $set: { occupancyStatus: "AVAILABLE", activeDraftId: null } },
        opts
      );
    }

    return draft;
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: cancelled.branchId.toString(),
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "DRAFT_CANCELLED",
    entityType: "OrderDraft",
    entityId: cancelled._id.toString(),
    summary: `${ctx.user.name} cancelled draft ${cancelled.draftNumber}.`,
  });

  return cancelled;
}

/**
 * Full Stage 03 transaction-safe order finalization workflow supporting
 * CASH, CARD, CREDIT (with credit-limit enforcement & ledger), and EMI (with atomic InstallmentPlan).
 */
export async function finalizeOrder(
  ctx: TenantContext,
  input: {
    branchId: string;
    idempotencyKey: string;
    orderType: OrderType;
    tableId?: string | null;
    draftId?: string | null;
    discountId?: string | null;
    paymentMethod: PaymentMethod;
    cashReceived?: number | null;
    customerId?: string | null;
    creditDueDate?: string | null;
    emiPlan?: {
      downPayment: number;
      numberOfInstallments: number;
      frequency: InstallmentFrequency;
      firstDueDate: string;
    } | null;
    notes?: string;
    items: CartItemInput[];
  }
) {
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const branchObjId = new Types.ObjectId(input.branchId);

  // Idempotency check
  const existingByKey = await Order.findOne({
    organizationId: orgObjId,
    idempotencyKey: input.idempotencyKey,
  }).lean();
  if (existingByKey) {
    return { order: existingByKey, deduplicated: true, installmentPlanNumber: null };
  }

  if (!ctx.organization.allowedOrderTypes.includes(input.orderType)) {
    throw new HttpError(
      400,
      `Order type "${input.orderType}" is not enabled for this organization.`,
      "ORDER_TYPE_DISABLED"
    );
  }

  // Enforce module entitlements for Credit & EMI
  if (input.paymentMethod === "CREDIT") {
    if (!ctx.effectiveModules.includes("customer_credit")) {
      throw new HttpError(
        403,
        "Customer Credit module is not enabled for your account.",
        "MODULE_FORBIDDEN"
      );
    }
    if (!input.customerId || !Types.ObjectId.isValid(input.customerId)) {
      throw new HttpError(
        400,
        "Select a customer to record a Credit sale.",
        "CUSTOMER_REQUIRED"
      );
    }
  }

  if (input.paymentMethod === "EMI") {
    if (!ctx.effectiveModules.includes("installments")) {
      throw new HttpError(
        403,
        "Installments module is not enabled for your account.",
        "MODULE_FORBIDDEN"
      );
    }
    if (!input.customerId || !Types.ObjectId.isValid(input.customerId)) {
      throw new HttpError(
        400,
        "Select a customer to create an EMI installment plan.",
        "CUSTOMER_REQUIRED"
      );
    }
    if (!input.emiPlan) {
      throw new HttpError(
        400,
        "Configure the EMI installment schedule before finalizing.",
        "EMI_PLAN_REQUIRED"
      );
    }
  }

  // Require an ACTIVE shift for the selected branch
  const activeShift = await Shift.findOne({
    organizationId: orgObjId,
    branchId: branchObjId,
    status: "OPEN",
  }).lean();

  if (!activeShift) {
    throw new HttpError(
      409,
      "No active shift is open for this branch. Open a shift in Shift Management before finalizing sales.",
      "NO_ACTIVE_SHIFT"
    );
  }

  // Server-side price, stock & discount validation
  const priced = await validateAndPriceCart({
    organizationId: ctx.organizationId,
    branchId: input.branchId,
    items: input.items,
    discountId: input.discountId,
    checkStock: true,
  });

  // Validate optional/required customer
  let customerDoc: { _id: Types.ObjectId; fullName: string } | null = null;
  if (input.customerId && Types.ObjectId.isValid(input.customerId)) {
    const foundCustomer = await Customer.findOne({
      _id: new Types.ObjectId(input.customerId),
      organizationId: orgObjId,
      status: "ACTIVE",
    })
      .select("_id fullName")
      .lean();
    if (!foundCustomer) {
      throw new HttpError(404, "Selected customer was not found or is inactive.", "CUSTOMER_NOT_FOUND");
    }
    customerDoc = foundCustomer;
  }

  // Cash validation
  let cashReceivedMinor: number | null = null;
  let changeAmountMinor: number | null = null;
  if (input.paymentMethod === "CASH") {
    cashReceivedMinor =
      input.cashReceived !== null && input.cashReceived !== undefined
        ? toMinor(input.cashReceived)
        : priced.totalMinor;
    if (cashReceivedMinor < priced.totalMinor) {
      throw new HttpError(
        400,
        "Cash received cannot be less than the final payable total.",
        "INSUFFICIENT_CASH"
      );
    }
    changeAmountMinor = cashReceivedMinor - priced.totalMinor;
  }

  // EMI validation
  let emiDownPaymentMinor = 0;
  let emiRemainingMinor = 0;
  if (input.paymentMethod === "EMI" && input.emiPlan) {
    emiDownPaymentMinor = toMinor(input.emiPlan.downPayment || 0);
    if (emiDownPaymentMinor < 0 || emiDownPaymentMinor >= priced.totalMinor) {
      throw new HttpError(
        400,
        "EMI down payment must be zero or less than the total sale amount.",
        "INVALID_DOWN_PAYMENT"
      );
    }
    emiRemainingMinor = priced.totalMinor - emiDownPaymentMinor;
  }

  let tableObjId: Types.ObjectId | null = null;
  let tableNumber: string | null = null;
  if (input.tableId && Types.ObjectId.isValid(input.tableId)) {
    const t = await Table.findOne({
      _id: new Types.ObjectId(input.tableId),
      organizationId: orgObjId,
      branchId: branchObjId,
    })
      .select("_id tableNumber")
      .lean();
    if (t) {
      tableObjId = t._id;
      tableNumber = t.tableNumber;
    }
  }

  const orderCount = await Order.countDocuments({ organizationId: orgObjId });
  const orderNumber = await generateNextSequenceCode("ORD", orderCount);

  let createdPlanNumber: string | null = null;

  const finalized = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);

    // 1. Save finalized order
    const [order] = await Order.create(
      [
        {
          organizationId: orgObjId,
          branchId: branchObjId,
          shiftId: activeShift._id,
          orderNumber,
          idempotencyKey: input.idempotencyKey,
          orderType: input.orderType,
          tableId: tableObjId,
          tableNumber,
          customerId: customerDoc?._id ?? null,
          customerName: customerDoc?.fullName ?? null,
          items: priced.snapshots,
          itemCount: priced.itemCount,
          discountId: priced.discountId,
          discountName: priced.discountName,
          subtotalMinor: priced.subtotalMinor,
          discountAmountMinor: priced.discountAmountMinor,
          totalMinor: priced.totalMinor,
          paymentMethod: input.paymentMethod,
          cashReceivedMinor,
          changeAmountMinor,
          status: "COMPLETED",
          linkedDraftId:
            input.draftId && Types.ObjectId.isValid(input.draftId)
              ? new Types.ObjectId(input.draftId)
              : null,
          cashierId: new Types.ObjectId(ctx.user.id),
          cashierName: ctx.user.name,
          notes: input.notes || "",
        },
      ],
      opts
    );

    // 2. Atomically deduct inventory & record stock movements
    for (const item of priced.snapshots) {
      await applyBranchStockMovement({
        organizationId: ctx.organizationId,
        branchId: input.branchId,
        productId: item.productId.toString(),
        productName: item.productName,
        variationId: item.variationId ? item.variationId.toString() : null,
        variationName: item.variationName,
        sku: item.sku,
        movementType: "SALE_DEDUCTION",
        quantity: item.quantity,
        referenceType: "ORDER",
        referenceId: order._id.toString(),
        referenceNumber: order.orderNumber,
        performedBy: ctx.user.id,
        performedByName: ctx.user.name,
        reason: `POS sale ${order.orderNumber}`,
        session,
      });
    }

    // 3. Payment-specific accounting, customer ledger, installment plan & financial events
    const shiftInc: Record<string, number> = {
      runningSalesMinor: priced.totalMinor,
      runningOrdersCount: 1,
      runningDiscountsMinor: priced.discountAmountMinor,
    };

    if (input.paymentMethod === "CASH") {
      shiftInc.runningCashSalesMinor = priced.totalMinor;
      shiftInc.expectedCashMinor = priced.totalMinor;
      if (customerDoc) {
        await Customer.findByIdAndUpdate(
          customerDoc._id,
          {
            $inc: {
              totalPurchasesMinor: priced.totalMinor,
              totalPaidMinor: priced.totalMinor,
            },
          },
          opts
        );
      }
      await emitFinancialEvent({
        organizationId: ctx.organizationId,
        branchId: input.branchId,
        eventRef: `CASH_SALE:${order._id.toString()}`,
        eventType: "CASH_SALE",
        sourceModule: "pos_terminal",
        sourceRecordId: order._id.toString(),
        sourceReference: order.orderNumber,
        amountMinor: priced.totalMinor,
        currency: ctx.organization.currency,
        paymentMethod: "CASH",
        accountHint: "Cash Drawer / Sales Revenue",
        recordedBy: ctx.user.id,
        recordedByName: ctx.user.name,
        session,
      });
    } else if (input.paymentMethod === "CARD") {
      shiftInc.runningCardSalesMinor = priced.totalMinor;
      if (customerDoc) {
        await Customer.findByIdAndUpdate(
          customerDoc._id,
          {
            $inc: {
              totalPurchasesMinor: priced.totalMinor,
              totalPaidMinor: priced.totalMinor,
            },
          },
          opts
        );
      }
      await emitFinancialEvent({
        organizationId: ctx.organizationId,
        branchId: input.branchId,
        eventRef: `CARD_SALE:${order._id.toString()}`,
        eventType: "CARD_SALE",
        sourceModule: "pos_terminal",
        sourceRecordId: order._id.toString(),
        sourceReference: order.orderNumber,
        amountMinor: priced.totalMinor,
        currency: ctx.organization.currency,
        paymentMethod: "CARD",
        accountHint: "Bank Card Clearing / Sales Revenue",
        recordedBy: ctx.user.id,
        recordedByName: ctx.user.name,
        session,
      });
    } else if (input.paymentMethod === "CREDIT" && customerDoc) {
      shiftInc.runningCreditSalesMinor = priced.totalMinor;
      await recordCustomerCreditSale({
        ctx,
        customerId: customerDoc._id.toString(),
        branchId: input.branchId,
        orderId: order._id,
        orderNumber: order.orderNumber,
        amountMinor: priced.totalMinor,
        dueDate: input.creditDueDate ? new Date(input.creditDueDate) : null,
        session,
      });
    } else if (input.paymentMethod === "EMI" && customerDoc && input.emiPlan) {
      shiftInc.runningEmiSalesMinor = priced.totalMinor;
      if (emiDownPaymentMinor > 0) {
        shiftInc.expectedCashMinor = emiDownPaymentMinor;
      }

      const planCount = await InstallmentPlan.countDocuments({
        organizationId: orgObjId,
      });
      const planNumber = await generateNextSequenceCode("EMI", planCount);
      createdPlanNumber = planNumber;

      const schedule = buildInstallmentSchedule({
        remainingMinor: emiRemainingMinor,
        numberOfInstallments: input.emiPlan.numberOfInstallments,
        frequency: input.emiPlan.frequency,
        firstDueDate: new Date(input.emiPlan.firstDueDate),
      });

      const productSummary = priced.snapshots
        .map(
          (i) =>
            `${i.productName}${i.variationName ? ` (${i.variationName})` : ""} ×${i.quantity}`
        )
        .join(", ");

      const [plan] = await InstallmentPlan.create(
        [
          {
            organizationId: orgObjId,
            branchId: branchObjId,
            planNumber,
            customerId: customerDoc._id,
            customerName: customerDoc.fullName,
            orderId: order._id,
            orderNumber: order.orderNumber,
            productSummary,
            totalSaleMinor: priced.totalMinor,
            downPaymentMinor: emiDownPaymentMinor,
            remainingMinor: emiRemainingMinor,
            numberOfInstallments: input.emiPlan.numberOfInstallments,
            frequency: input.emiPlan.frequency,
            firstDueDate: new Date(input.emiPlan.firstDueDate),
            schedule,
            amountPaidMinor: 0,
            outstandingMinor: emiRemainingMinor,
            status: "ACTIVE",
            createdBy: new Types.ObjectId(ctx.user.id),
            createdByName: ctx.user.name,
            notes: input.notes || `Created from POS order ${order.orderNumber}`,
          },
        ],
        opts
      );

      await Customer.findByIdAndUpdate(
        customerDoc._id,
        {
          $inc: {
            totalPurchasesMinor: priced.totalMinor,
            totalPaidMinor: emiDownPaymentMinor,
          },
        },
        opts
      );

      await emitFinancialEvent({
        organizationId: ctx.organizationId,
        branchId: input.branchId,
        eventRef: `EMI_SALE:${order._id.toString()}`,
        eventType: "EMI_SALE",
        sourceModule: "installments",
        sourceRecordId: plan._id.toString(),
        sourceReference: planNumber,
        amountMinor: priced.totalMinor,
        currency: ctx.organization.currency,
        paymentMethod: "EMI",
        accountHint: "Installment Receivable / Sales Revenue",
        recordedBy: ctx.user.id,
        recordedByName: ctx.user.name,
        notes: `EMI plan ${planNumber} for ${customerDoc.fullName}`,
        session,
      });

      if (emiDownPaymentMinor > 0) {
        await emitFinancialEvent({
          organizationId: ctx.organizationId,
          branchId: input.branchId,
          eventRef: `EMI_DOWN_PAYMENT:${order._id.toString()}`,
          eventType: "EMI_DOWN_PAYMENT",
          sourceModule: "installments",
          sourceRecordId: plan._id.toString(),
          sourceReference: planNumber,
          amountMinor: emiDownPaymentMinor,
          currency: ctx.organization.currency,
          paymentMethod: "CASH",
          accountHint: "Cash Drawer / EMI Down Payment",
          recordedBy: ctx.user.id,
          recordedByName: ctx.user.name,
          notes: `Down payment on ${planNumber}`,
          session,
        });
      }
    }

    // 3b. Emit Cost of Goods Sold (COGS) from actual recorded inventory purchase costs
    const totalCogsMinor = priced.snapshots.reduce(
      (sum, item) => sum + (item.purchasePriceMinor || 0) * item.quantity,
      0
    );
    if (totalCogsMinor > 0) {
      await emitFinancialEvent({
        organizationId: ctx.organizationId,
        branchId: input.branchId,
        eventRef: `COGS_RECORDED:${order._id.toString()}`,
        eventType: "COGS_RECORDED",
        sourceModule: "pos_terminal",
        sourceRecordId: order._id.toString(),
        sourceReference: order.orderNumber,
        amountMinor: totalCogsMinor,
        currency: ctx.organization.currency,
        accountHint: "Cost of Goods Sold / Inventory",
        recordedBy: ctx.user.id,
        recordedByName: ctx.user.name,
        notes: `Inventory cost of goods sold for ${order.orderNumber}`,
        session,
      });
    }

    // 4. Update active shift totals atomically
    await Shift.findByIdAndUpdate(activeShift._id, { $inc: shiftInc }, opts);

    // 5. Close linked draft & release linked table
    if (input.draftId && Types.ObjectId.isValid(input.draftId)) {
      const closedDraft = await OrderDraft.findOneAndUpdate(
        {
          _id: new Types.ObjectId(input.draftId),
          organizationId: orgObjId,
          status: "ACTIVE",
        },
        { $set: { status: "FINALIZED", finalizedOrderId: order._id } },
        { new: true, ...opts }
      );
      if (closedDraft?.tableId) {
        tableObjId = closedDraft.tableId;
      }
    }

    if (tableObjId) {
      await Table.findOneAndUpdate(
        { _id: tableObjId, organizationId: orgObjId },
        { $set: { occupancyStatus: "AVAILABLE", activeDraftId: null } },
        opts
      );
    }

    return order.toObject();
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: input.branchId,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "ORDER_FINALIZED",
    entityType: "Order",
    entityId: finalized._id.toString(),
    summary: `${ctx.user.name} finalized order ${finalized.orderNumber} (${input.paymentMethod}, ${(
      finalized.totalMinor / 100
    ).toLocaleString()} ${ctx.organization.currency})${
      createdPlanNumber ? ` — EMI Plan ${createdPlanNumber}` : ""
    }.`,
  });

  return {
    order: finalized,
    deduplicated: false,
    installmentPlanNumber: createdPlanNumber,
  };
}

/**
 * Safe auditable order refund / return workflow.
 * - Never deletes the original order.
 * - Restores inventory & reverses COGS ONLY when returned goods are accepted back into stock.
 * - Reverses customer credit balance if refundMethod === "CREDIT_REVERSAL".
 */
export async function refundOrder(
  ctx: TenantContext,
  orderId: string,
  input: {
    reason: string;
    refundMethod: "CASH" | "CARD" | "CREDIT_REVERSAL";
    restockItems: boolean;
    idempotencyKey: string;
  }
) {
  if (!Types.ObjectId.isValid(orderId)) {
    throw new HttpError(400, "Invalid order ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);

  const refunded = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const order = await Order.findOneAndUpdate(
      {
        _id: new Types.ObjectId(orderId),
        organizationId: orgObjId,
        status: "COMPLETED",
      },
      {
        $set: {
          status: "REFUNDED",
          refundedAt: new Date(),
          refundReason: input.reason.trim(),
          refundMethod: input.refundMethod,
          restockedOnRefund: input.restockItems,
          refundedBy: new Types.ObjectId(ctx.user.id),
          refundedByName: ctx.user.name,
        },
      },
      { new: true, ...opts }
    );

    if (!order) {
      const existing = await Order.findOne(
        { _id: new Types.ObjectId(orderId), organizationId: orgObjId },
        null,
        opts
      ).lean();
      if (!existing) {
        throw new HttpError(404, "Order not found.", "NOT_FOUND");
      }
      throw new HttpError(
        409,
        `Order ${existing.orderNumber} is already ${existing.status.toLowerCase()}.`,
        "ALREADY_REFUNDED"
      );
    }

    // Restore stock ONLY if returned goods are accepted back into inventory
    let totalCogsMinor = 0;
    if (input.restockItems) {
      for (const item of order.items) {
        totalCogsMinor += (item.purchasePriceMinor || 0) * item.quantity;
        await applyBranchStockMovement({
          organizationId: ctx.organizationId,
          branchId: order.branchId.toString(),
          productId: item.productId.toString(),
          productName: item.productName,
          variationId: item.variationId ? item.variationId.toString() : null,
          variationName: item.variationName,
          sku: item.sku,
          movementType: "SALE_RETURN",
          quantity: item.quantity,
          referenceType: "ORDER_REFUND",
          referenceId: order._id.toString(),
          referenceNumber: order.orderNumber,
          performedBy: ctx.user.id,
          performedByName: ctx.user.name,
          reason: `Returned to stock via refund of ${order.orderNumber}: ${input.reason}`,
          session,
        });
      }
    }

    // Adjust customer credit ledger if refunding a credit sale via CREDIT_REVERSAL
    if (input.refundMethod === "CREDIT_REVERSAL" && order.customerId) {
      const customer = await Customer.findOne(
        { _id: order.customerId, organizationId: orgObjId },
        null,
        opts
      );
      if (customer) {
        const prev = customer.outstandingBalanceMinor;
        const creditReduction = Math.min(prev, order.totalMinor);
        const next = prev - creditReduction;
        customer.outstandingBalanceMinor = next;
        await customer.save(opts);

        if (creditReduction > 0) {
          const count = await CustomerCreditEntry.countDocuments({
            organizationId: orgObjId,
          });
          const refNo = await generateNextSequenceCode("REV", count);
          await CustomerCreditEntry.create(
            [
              {
                organizationId: orgObjId,
                branchId: order.branchId,
                customerId: customer._id,
                customerName: customer.fullName,
                referenceNumber: refNo,
                orderId: order._id,
                orderNumber: order.orderNumber,
                transactionType: "REVERSAL",
                debitMinor: 0,
                creditMinor: creditReduction,
                previousBalanceMinor: prev,
                newBalanceMinor: next,
                recordedBy: new Types.ObjectId(ctx.user.id),
                recordedByName: ctx.user.name,
                notes: `Order ${order.orderNumber} refunded: ${input.reason}`,
              },
            ],
            opts
          );
        }
      }
    }

    await emitFinancialEvent({
      organizationId: ctx.organizationId,
      branchId: order.branchId.toString(),
      eventRef: `SALE_REFUND:${order._id.toString()}`,
      eventType: "SALE_REFUND",
      sourceModule: "order_desk",
      sourceRecordId: order._id.toString(),
      sourceReference: order.orderNumber,
      amountMinor: order.totalMinor,
      currency: ctx.organization.currency,
      paymentMethod: input.refundMethod,
      accountHint: "Sales Refund Reversal",
      recordedBy: ctx.user.id,
      recordedByName: ctx.user.name,
      notes: `Refund of order ${order.orderNumber} (${input.refundMethod}): ${input.reason}`,
      session,
    });

    if (input.restockItems && totalCogsMinor > 0) {
      await emitFinancialEvent({
        organizationId: ctx.organizationId,
        branchId: order.branchId.toString(),
        eventRef: `COGS_REVERSAL:${order._id.toString()}`,
        eventType: "COGS_REVERSAL",
        sourceModule: "order_desk",
        sourceRecordId: order._id.toString(),
        sourceReference: order.orderNumber,
        amountMinor: totalCogsMinor,
        currency: ctx.organization.currency,
        accountHint: "Inventory / COGS Return Reversal",
        recordedBy: ctx.user.id,
        recordedByName: ctx.user.name,
        notes: `Restocked COGS reversal for refunded order ${order.orderNumber}`,
        session,
      });
    }

    return order.toObject();
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: refunded.branchId.toString(),
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "ORDER_REFUNDED",
    entityType: "Order",
    entityId: refunded._id.toString(),
    summary: `${ctx.user.name} refunded order ${refunded.orderNumber} (${input.refundMethod}, restocked: ${input.restockItems ? "yes" : "no"}).`,
  });

  return refunded;
}
