import { Types } from "mongoose";
import { Product, PurchaseReceipt, Vendor, VendorPayment } from "@/models";
import { HttpError, type TenantContext } from "@/lib/tenant";
import { toMinor } from "@/lib/money";
import { runWithOptionalTransaction, sessionOpts } from "@/lib/transactions";
import {
  applyBranchStockMovement,
  generateNextSequenceCode,
} from "@/services/inventory.service";
import { emitFinancialEvent } from "@/services/financial-event.service";
import { writeAuditLog } from "@/services/audit.service";
import type { ExpensePaymentMethod, PurchasePaymentStatus } from "@/types";

export interface CreatePurchaseReceiptInput {
  vendorId: string;
  branchId: string;
  receiptReference: string;
  receiptDate?: string;
  paymentStatus: PurchasePaymentStatus;
  paidAmount?: number;
  confirmImmediately?: boolean;
  notes?: string;
  items: Array<{
    productId: string;
    variationId?: string | null;
    quantity: number;
    purchasePrice: number;
  }>;
}

export async function createPurchaseReceipt(
  ctx: TenantContext,
  input: CreatePurchaseReceiptInput
) {
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  if (!Types.ObjectId.isValid(input.vendorId)) {
    throw new HttpError(400, "Invalid vendor ID.", "INVALID_VENDOR");
  }

  const vendor = await Vendor.findOne({
    _id: new Types.ObjectId(input.vendorId),
    organizationId: orgObjId,
  }).lean();
  if (!vendor) {
    throw new HttpError(404, "Vendor not found in this organization.", "NOT_FOUND");
  }

  const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
  const products = await Product.find({
    _id: { $in: productIds.map((id) => new Types.ObjectId(id)) },
    organizationId: orgObjId,
  }).lean();
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  let totalAmountMinor = 0;
  const lineItems = input.items.map((item) => {
    const product = productMap.get(item.productId);
    if (!product) {
      throw new HttpError(404, "One or more products were not found.", "PRODUCT_NOT_FOUND");
    }
    const variation = item.variationId
      ? product.variations.find((v) => v._id.toString() === item.variationId)
      : null;
    if (item.variationId && !variation) {
      throw new HttpError(404, `Variation not found for ${product.name}.`, "VARIATION_NOT_FOUND");
    }

    const priceMinor = toMinor(item.purchasePrice);
    const lineTotalMinor = priceMinor * item.quantity;
    totalAmountMinor += lineTotalMinor;

    return {
      productId: product._id,
      productName: product.name,
      variationId: variation ? variation._id : null,
      variationName: variation ? variation.name : null,
      sku: variation ? variation.sku : product.sku,
      quantity: item.quantity,
      purchasePriceMinor: priceMinor,
      lineTotalMinor,
    };
  });

  const paidAmountMinor =
    input.paymentStatus === "PAID"
      ? totalAmountMinor
      : input.paymentStatus === "UNPAID"
      ? 0
      : Math.min(totalAmountMinor, toMinor(input.paidAmount ?? 0));

  const receipt = await PurchaseReceipt.create({
    organizationId: orgObjId,
    branchId: new Types.ObjectId(input.branchId),
    vendorId: vendor._id,
    vendorName: vendor.name,
    receiptReference: input.receiptReference.trim().toUpperCase(),
    receiptDate: input.receiptDate ? new Date(input.receiptDate) : new Date(),
    items: lineItems,
    totalAmountMinor,
    paymentStatus: input.paymentStatus,
    paidAmountMinor,
    status: "DRAFT",
    notes: input.notes || "",
    createdBy: new Types.ObjectId(ctx.user.id),
    createdByName: ctx.user.name,
  });

  if (input.confirmImmediately) {
    return confirmPurchaseReceipt(ctx, receipt._id.toString());
  }

  return receipt;
}

export async function confirmPurchaseReceipt(
  ctx: TenantContext,
  receiptId: string
) {
  if (!Types.ObjectId.isValid(receiptId)) {
    throw new HttpError(400, "Invalid purchase receipt ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);

  const confirmed = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const financialEventRef = `FIN-PUR-${Date.now()}`;

    // Atomic status check prevents duplicate confirmation
    const receipt = await PurchaseReceipt.findOneAndUpdate(
      {
        _id: new Types.ObjectId(receiptId),
        organizationId: orgObjId,
        status: "DRAFT",
      },
      {
        $set: {
          status: "CONFIRMED",
          confirmedAt: new Date(),
          confirmedBy: new Types.ObjectId(ctx.user.id),
          confirmedByName: ctx.user.name,
          financialEventRef,
        },
      },
      { new: true, ...opts }
    );

    if (!receipt) {
      const existing = await PurchaseReceipt.findOne(
        { _id: new Types.ObjectId(receiptId), organizationId: orgObjId },
        null,
        opts
      ).lean();
      if (!existing) {
        throw new HttpError(404, "Purchase receipt not found.", "NOT_FOUND");
      }
      throw new HttpError(
        409,
        "This purchase receipt has already been confirmed.",
        "DUPLICATE_CONFIRMATION"
      );
    }

    for (const item of receipt.items) {
      await applyBranchStockMovement({
        organizationId: ctx.organizationId,
        branchId: receipt.branchId.toString(),
        productId: item.productId.toString(),
        productName: item.productName,
        variationId: item.variationId ? item.variationId.toString() : null,
        variationName: item.variationName,
        sku: item.sku,
        movementType: "PURCHASE_RECEIPT",
        quantity: item.quantity,
        referenceType: "PURCHASE_RECEIPT",
        referenceId: receipt._id.toString(),
        referenceNumber: receipt.receiptReference,
        performedBy: ctx.user.id,
        performedByName: ctx.user.name,
        reason: `Vendor purchase receipt ${receipt.receiptReference} (${receipt.vendorName})`,
        session,
      });
    }

    const unpaidMinor = Math.max(
      0,
      receipt.totalAmountMinor - receipt.paidAmountMinor
    );
    if (unpaidMinor > 0) {
      await Vendor.findByIdAndUpdate(
        receipt.vendorId,
        { $inc: { outstandingBalanceMinor: unpaidMinor } },
        opts
      );
    }

    await emitFinancialEvent({
      organizationId: ctx.organizationId,
      branchId: receipt.branchId.toString(),
      eventRef: `VENDOR_PURCHASE:${receipt._id.toString()}`,
      eventType: "VENDOR_PURCHASE",
      sourceModule: "vendors",
      sourceRecordId: receipt._id.toString(),
      sourceReference: receipt.receiptReference,
      amountMinor: receipt.totalAmountMinor,
      currency: ctx.organization.currency,
      accountHint: "Inventory Purchases / Accounts Payable",
      recordedBy: ctx.user.id,
      recordedByName: ctx.user.name,
      notes: `Purchase receipt ${receipt.receiptReference} from ${receipt.vendorName}`,
      session,
    });

    if (receipt.paidAmountMinor > 0) {
      await emitFinancialEvent({
        organizationId: ctx.organizationId,
        branchId: receipt.branchId.toString(),
        eventRef: `VENDOR_PAYMENT:${receipt._id.toString()}`,
        eventType: "VENDOR_PAYMENT",
        sourceModule: "vendors",
        sourceRecordId: receipt._id.toString(),
        sourceReference: receipt.receiptReference,
        amountMinor: receipt.paidAmountMinor,
        currency: ctx.organization.currency,
        paymentMethod: "CASH",
        accountHint: "Vendor Cash/Bank Disbursement",
        recordedBy: ctx.user.id,
        recordedByName: ctx.user.name,
        notes: `Paid on receipt ${receipt.receiptReference} (${receipt.vendorName})`,
        session,
      });
    }

    return receipt;
  });

  // Record corresponding financial event in AuditLog for Stage 03 Finance integration
  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: confirmed.branchId.toString(),
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "PURCHASE_RECEIPT_CONFIRMED",
    entityType: "PurchaseReceipt",
    entityId: confirmed._id.toString(),
    summary: `${ctx.user.name} confirmed purchase receipt ${confirmed.receiptReference} from ${confirmed.vendorName} (${confirmed.items.length} line items).`,
    metadata: {
      financialEventType: "VENDOR_PURCHASE",
      financialEventRef: confirmed.financialEventRef,
      vendorId: confirmed.vendorId.toString(),
      totalAmountMinor: confirmed.totalAmountMinor,
      paidAmountMinor: confirmed.paidAmountMinor,
      paymentStatus: confirmed.paymentStatus,
    },
  });

  return confirmed;
}

/**
 * Records a payment toward a vendor's outstanding Accounts Payable balance.
 * Posts Dr Accounts Payable / Cr Cash or Bank when Finance is enabled.
 */
export async function recordVendorPayment(
  ctx: TenantContext,
  vendorId: string,
  input: {
    branchId: string;
    amount: number;
    paymentMethod: ExpensePaymentMethod;
    paymentReference?: string;
    idempotencyKey: string;
    notes?: string;
  }
) {
  if (!Types.ObjectId.isValid(vendorId)) {
    throw new HttpError(400, "Invalid vendor ID.", "INVALID_VENDOR");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const amountMinor = toMinor(input.amount);
  if (amountMinor <= 0) {
    throw new HttpError(400, "Payment amount must be positive.", "INVALID_AMOUNT");
  }

  const dup = await VendorPayment.findOne({
    organizationId: orgObjId,
    idempotencyKey: input.idempotencyKey,
  }).lean();
  if (dup) return { payment: dup, deduplicated: true };

  const payment = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const vendor = await Vendor.findOne(
      { _id: new Types.ObjectId(vendorId), organizationId: orgObjId },
      null,
      opts
    );
    if (!vendor) {
      throw new HttpError(404, "Vendor not found.", "NOT_FOUND");
    }
    if (amountMinor > vendor.outstandingBalanceMinor) {
      throw new HttpError(
        400,
        `Payment exceeds vendor payable balance of ${(
          vendor.outstandingBalanceMinor / 100
        ).toLocaleString()} ${ctx.organization.currency}.`,
        "OVERPAYMENT_BLOCKED"
      );
    }

    vendor.outstandingBalanceMinor -= amountMinor;
    await vendor.save(opts);

    const count = await VendorPayment.countDocuments({ organizationId: orgObjId });
    const receiptNumber = await generateNextSequenceCode("VNDP", count);

    const [created] = await VendorPayment.create(
      [
        {
          organizationId: orgObjId,
          branchId: new Types.ObjectId(input.branchId),
          vendorId: vendor._id,
          vendorName: vendor.name,
          receiptNumber,
          idempotencyKey: input.idempotencyKey,
          amountMinor,
          paymentMethod: input.paymentMethod,
          paymentReference: input.paymentReference || "",
          paidAt: new Date(),
          recordedBy: new Types.ObjectId(ctx.user.id),
          recordedByName: ctx.user.name,
          notes: input.notes || "",
        },
      ],
      opts
    );

    await emitFinancialEvent({
      organizationId: ctx.organizationId,
      branchId: input.branchId,
      eventRef: `VENDOR_PAYMENT:${created._id.toString()}`,
      eventType: "VENDOR_PAYMENT",
      sourceModule: "vendors",
      sourceRecordId: created._id.toString(),
      sourceReference: receiptNumber,
      amountMinor,
      currency: ctx.organization.currency,
      paymentMethod: input.paymentMethod,
      accountHint:
        input.paymentMethod === "BANK_TRANSFER"
          ? "Bank / Accounts Payable"
          : "Cash / Accounts Payable",
      recordedBy: ctx.user.id,
      recordedByName: ctx.user.name,
      notes: `Vendor payable settlement ${receiptNumber} to ${vendor.name}`,
      session,
    });

    return created.toObject();
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: input.branchId,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "VENDOR_PAYMENT_RECORDED",
    entityType: "VendorPayment",
    entityId: payment._id.toString(),
    summary: `${ctx.user.name} recorded vendor payment ${payment.receiptNumber} (${(
      amountMinor / 100
    ).toLocaleString()} ${ctx.organization.currency}) to ${payment.vendorName}.`,
  });

  return { payment, deduplicated: false };
}
