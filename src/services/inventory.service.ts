import { Types, type ClientSession } from "mongoose";
import {
  Branch,
  BranchStock,
  InventoryRequest,
  Product,
  ProductCategory,
  ProductUnit,
  StockMovement,
} from "@/models";
import { HttpError, type TenantContext } from "@/lib/tenant";
import { runWithOptionalTransaction, sessionOpts } from "@/lib/transactions";
import { writeAuditLog } from "@/services/audit.service";
import type { StockMovementType } from "@/types";

export interface StockMutationInput {
  organizationId: string;
  branchId: string;
  productId: string;
  productName: string;
  variationId: string | null;
  variationName: string | null;
  sku: string;
  minStockLevel?: number;
  movementType: StockMovementType;
  /** Positive magnitude for additions/deductions; target absolute value for STOCK_ADJUSTMENT */
  quantity: number;
  referenceType: string;
  referenceId?: string | null;
  referenceNumber?: string | null;
  performedBy: string | null;
  performedByName: string;
  reason: string;
  session: ClientSession | null;
}

/**
 * Authoritative stock updater.
 * - Uses atomic conditional MongoDB updates to prevent negative stock and overselling.
 * - Always inserts a corresponding StockMovement record.
 */
export async function applyBranchStockMovement(input: StockMutationInput) {
  const orgObjId = new Types.ObjectId(input.organizationId);
  const branchObjId = new Types.ObjectId(input.branchId);
  const productObjId = new Types.ObjectId(input.productId);
  const variationObjId = input.variationId
    ? new Types.ObjectId(input.variationId)
    : null;
  const opts = sessionOpts(input.session);

  const filter = {
    organizationId: orgObjId,
    branchId: branchObjId,
    productId: productObjId,
    variationId: variationObjId,
  };

  let previousQuantity = 0;
  let newQuantity = 0;
  let deltaQuantity = 0;

  const isDeduction =
    input.movementType === "SALE_DEDUCTION" ||
    input.movementType === "STOCK_REDUCTION";

  if (isDeduction) {
    const deductQty = Math.abs(input.quantity);
    if (deductQty <= 0) {
      throw new HttpError(400, "Deduction quantity must be positive.", "INVALID_QTY");
    }

    // Atomic conditional decrement guarantees quantity never goes negative
    const updated = await BranchStock.findOneAndUpdate(
      { ...filter, quantity: { $gte: deductQty } },
      { $inc: { quantity: -deductQty } },
      { new: true, ...opts }
    ).lean();

    if (!updated) {
      const current = await BranchStock.findOne(filter, null, opts).lean();
      const avail = current?.quantity ?? 0;
      throw new HttpError(
        409,
        `Insufficient stock for ${input.productName}${
          input.variationName ? ` (${input.variationName})` : ""
        }. Available: ${avail}, requested: ${deductQty}.`,
        "INSUFFICIENT_STOCK"
      );
    }

    newQuantity = updated.quantity;
    previousQuantity = newQuantity + deductQty;
    deltaQuantity = -deductQty;
  } else if (input.movementType === "STOCK_ADJUSTMENT") {
    const targetQty = Math.max(0, input.quantity);
    const existing = await BranchStock.findOne(filter, null, opts).lean();
    previousQuantity = existing?.quantity ?? 0;
    newQuantity = targetQty;
    deltaQuantity = newQuantity - previousQuantity;

    await BranchStock.findOneAndUpdate(
      filter,
      {
        $set: {
          quantity: targetQty,
          ...(input.minStockLevel !== undefined
            ? { minStockLevel: input.minStockLevel }
            : {}),
        },
        $setOnInsert: {
          ...(input.minStockLevel === undefined ? { minStockLevel: 5 } : {}),
        },
      },
      { upsert: true, new: true, ...opts }
    );
  } else {
    // INITIAL_STOCK, STOCK_ADDITION, PURCHASE_RECEIPT, INVENTORY_REQUEST_FULFILLMENT
    const addQty = Math.abs(input.quantity);
    const updated = await BranchStock.findOneAndUpdate(
      filter,
      {
        $inc: { quantity: addQty },
        $setOnInsert: {
          minStockLevel: input.minStockLevel ?? 5,
        },
      },
      { upsert: true, new: true, ...opts }
    ).lean();

    newQuantity = updated.quantity;
    previousQuantity = newQuantity - addQty;
    deltaQuantity = addQty;
  }

  const [movement] = await StockMovement.create(
    [
      {
        organizationId: orgObjId,
        branchId: branchObjId,
        productId: productObjId,
        productName: input.productName,
        variationId: variationObjId,
        variationName: input.variationName,
        sku: input.sku,
        quantity: deltaQuantity,
        movementType: input.movementType,
        previousQuantity,
        newQuantity,
        referenceType: input.referenceType,
        referenceId: input.referenceId ?? null,
        referenceNumber: input.referenceNumber ?? null,
        performedBy:
          input.performedBy && Types.ObjectId.isValid(input.performedBy)
            ? new Types.ObjectId(input.performedBy)
            : null,
        performedByName: input.performedByName,
        reason: input.reason,
      },
    ],
    opts
  );

  return { previousQuantity, newQuantity, movement };
}

/**
 * Verifies every SKU (product SKU + variation SKUs) is unique within the organization.
 */
export async function assertUniqueSkusInOrg(
  organizationId: string,
  skus: string[],
  excludeProductId?: string
) {
  const normalized = skus.map((s) => s.trim().toUpperCase()).filter(Boolean);
  const uniqueSet = new Set(normalized);
  if (uniqueSet.size !== normalized.length) {
    throw new HttpError(
      400,
      "Duplicate SKU detected between the product and its variations.",
      "DUPLICATE_SKU"
    );
  }

  const filter: Record<string, unknown> = {
    organizationId: new Types.ObjectId(organizationId),
    $or: [{ sku: { $in: normalized } }, { "variations.sku": { $in: normalized } }],
  };
  if (excludeProductId && Types.ObjectId.isValid(excludeProductId)) {
    filter._id = { $ne: new Types.ObjectId(excludeProductId) };
  }

  const conflict = await Product.findOne(filter).select("name sku variations.sku").lean();
  if (conflict) {
    throw new HttpError(
      409,
      `SKU already in use by product "${conflict.name}" in this organization.`,
      "DUPLICATE_SKU"
    );
  }
}

export async function generateNextSequenceCode(
  prefix: string,
  count: number
): Promise<string> {
  const year = new Date().getFullYear();
  const suffix = String(count + 1).padStart(4, "0");
  const rand = Math.floor(10 + Math.random() * 89);
  return `${prefix}-${year}-${suffix}-${rand}`;
}

export async function getInventoryProductsDashboard(params: {
  organizationId: string;
  branchId: string | null;
  search?: string;
  categoryId?: string;
  stockStatus?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const orgObjId = new Types.ObjectId(params.organizationId);
  const productFilter: Record<string, unknown> = { organizationId: orgObjId };

  if (params.categoryId && params.categoryId !== "ALL" && Types.ObjectId.isValid(params.categoryId)) {
    productFilter.categoryId = new Types.ObjectId(params.categoryId);
  }
  if (params.status && params.status !== "ALL") {
    productFilter.status = params.status;
  }
  if (params.search?.trim()) {
    const q = params.search.trim();
    productFilter.$or = [
      { name: { $regex: q, $options: "i" } },
      { sku: { $regex: q, $options: "i" } },
      { "variations.name": { $regex: q, $options: "i" } },
      { "variations.sku": { $regex: q, $options: "i" } },
    ];
  }

  const stockFilter: Record<string, unknown> = { organizationId: orgObjId };
  if (params.branchId && Types.ObjectId.isValid(params.branchId)) {
    stockFilter.branchId = new Types.ObjectId(params.branchId);
  }

  const [allProducts, categories, units, stockDocs, branches] = await Promise.all([
    Product.find(productFilter).sort({ createdAt: -1 }).lean(),
    ProductCategory.find({ organizationId: orgObjId }).select("_id name").lean(),
    ProductUnit.find({ organizationId: orgObjId }).select("_id name symbol").lean(),
    BranchStock.find(stockFilter).lean(),
    Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
  ]);

  const catMap = new Map(categories.map((c) => [c._id.toString(), c.name]));
  const unitMap = new Map(
    units.map((u) => [u._id.toString(), { name: u.name, symbol: u.symbol }])
  );
  const branchMap = new Map(branches.map((b) => [b._id.toString(), b.name]));

  // Aggregate stock by productId + variationId (across selected branch or all branches)
  const stockQtyMap = new Map<string, number>();
  for (const s of stockDocs) {
    const key = `${s.productId.toString()}::${s.variationId ? s.variationId.toString() : "SIMPLE"}`;
    stockQtyMap.set(key, (stockQtyMap.get(key) ?? 0) + s.quantity);
  }

  let totalProducts = 0;
  let activeProducts = 0;
  let lowStockProducts = 0;
  let outOfStockProducts = 0;
  let purchaseValueMinor = 0;
  let retailValueMinor = 0;

  const enriched = allProducts.map((p) => {
    const pid = p._id.toString();
    const baseUnit = unitMap.get(p.unitId.toString()) ?? { name: "Unit", symbol: "u" };

    let totalStock = 0;
    let isLowStock = false;
    let isOutOfStock = false;
    let productPurchaseVal = 0;
    let productRetailVal = 0;

    const variations = (p.variations || []).map((v) => {
      const vid = v._id.toString();
      const qty = stockQtyMap.get(`${pid}::${vid}`) ?? 0;
      const vUnit = v.unitId
        ? unitMap.get(v.unitId.toString()) ?? baseUnit
        : baseUnit;

      totalStock += qty;
      productPurchaseVal += qty * v.purchasePriceMinor;
      productRetailVal += qty * v.salePriceMinor;

      return {
        id: vid,
        name: v.name,
        sku: v.sku,
        unitId: v.unitId ? v.unitId.toString() : p.unitId.toString(),
        unitSymbol: vUnit.symbol,
        purchasePriceMinor: v.purchasePriceMinor,
        salePriceMinor: v.salePriceMinor,
        minStockLevel: v.minStockLevel,
        stock: qty,
        imageUrl: v.imageUrl,
        status: v.status,
        conversionFactor: v.conversionFactor ?? null,
        baseUnitId: v.baseUnitId ? v.baseUnitId.toString() : null,
      };
    });

    if (p.hasVariations && variations.length > 0) {
      const activeVars = variations.filter((v) => v.status === "ACTIVE");
      const checkVars = activeVars.length > 0 ? activeVars : variations;
      isOutOfStock = checkVars.every((v) => v.stock <= 0);
      isLowStock =
        !isOutOfStock && checkVars.some((v) => v.stock <= v.minStockLevel);
    } else {
      totalStock = stockQtyMap.get(`${pid}::SIMPLE`) ?? 0;
      productPurchaseVal = totalStock * p.purchasePriceMinor;
      productRetailVal = totalStock * p.salePriceMinor;
      isOutOfStock = totalStock <= 0;
      isLowStock = !isOutOfStock && totalStock <= p.minStockLevel;
    }

    totalProducts += 1;
    if (p.status === "ACTIVE") activeProducts += 1;
    if (isOutOfStock) outOfStockProducts += 1;
    else if (isLowStock) lowStockProducts += 1;

    purchaseValueMinor += productPurchaseVal;
    retailValueMinor += productRetailVal;

    const stockStatus: "OUT_OF_STOCK" | "LOW_STOCK" | "IN_STOCK" = isOutOfStock
      ? "OUT_OF_STOCK"
      : isLowStock
      ? "LOW_STOCK"
      : "IN_STOCK";

    return {
      id: pid,
      sku: p.sku,
      name: p.name,
      categoryId: p.categoryId.toString(),
      categoryName: catMap.get(p.categoryId.toString()) ?? "Uncategorized",
      unitId: p.unitId.toString(),
      unitName: baseUnit.name,
      unitSymbol: baseUnit.symbol,
      description: p.description,
      imageUrl: p.imageUrl,
      hasVariations: p.hasVariations,
      purchasePriceMinor: p.purchasePriceMinor,
      salePriceMinor: p.salePriceMinor,
      minStockLevel: p.minStockLevel,
      stock: totalStock,
      stockStatus,
      variations,
      branchId: p.branchId ? p.branchId.toString() : null,
      branchName: p.branchId ? branchMap.get(p.branchId.toString()) ?? null : null,
      status: p.status,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  });

  const stockFiltered =
    params.stockStatus && params.stockStatus !== "ALL"
      ? enriched.filter((p) => p.stockStatus === params.stockStatus)
      : enriched;

  const page = Math.max(1, params.page || 1);
  const limit = Math.min(100, Math.max(1, params.limit || 20));
  const totalCount = stockFiltered.length;
  const paginated = stockFiltered.slice((page - 1) * limit, page * limit);

  return {
    metrics: {
      totalProducts,
      activeProducts,
      lowStockProducts,
      outOfStockProducts,
      purchaseValueMinor,
      retailValueMinor,
    },
    products: paginated,
    pagination: {
      page,
      limit,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
    },
  };
}

export async function processInventoryRequestAction(
  ctx: TenantContext,
  requestId: string,
  input: {
    action: "APPROVE" | "REJECT" | "FULFILL";
    adminRemarks?: string;
    receivedQuantity?: number;
  }
) {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new HttpError(400, "Invalid inventory request ID.", "INVALID_ID");
  }

  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const reqDoc = await InventoryRequest.findOne({
    _id: new Types.ObjectId(requestId),
    organizationId: orgObjId,
  });

  if (!reqDoc) {
    throw new HttpError(404, "Inventory request not found.", "NOT_FOUND");
  }

  // Team members cannot approve their own requests unless explicitly allowed via admin role
  if (
    reqDoc.requestedBy.toString() === ctx.user.id &&
    ctx.user.role === "TEAM_MEMBER"
  ) {
    throw new HttpError(
      403,
      "You cannot approve or fulfill your own inventory request.",
      "SELF_APPROVAL_FORBIDDEN"
    );
  }

  if (input.action === "APPROVE") {
    if (reqDoc.status !== "PENDING") {
      throw new HttpError(
        400,
        `Only pending requests can be approved (current status: ${reqDoc.status}).`,
        "INVALID_TRANSITION"
      );
    }
    reqDoc.status = "APPROVED";
    reqDoc.adminRemarks = input.adminRemarks || "";
    reqDoc.reviewedBy = new Types.ObjectId(ctx.user.id);
    reqDoc.reviewedByName = ctx.user.name;
    reqDoc.reviewedAt = new Date();
    await reqDoc.save();

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: reqDoc.branchId.toString(),
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "INVENTORY_REQUEST_APPROVED",
      entityType: "InventoryRequest",
      entityId: reqDoc._id.toString(),
      summary: `${ctx.user.name} approved inventory request ${reqDoc.requestNumber} (${reqDoc.productName} x${reqDoc.requestedQuantity}). Stock unchanged until receipt confirmed.`,
    });

    return reqDoc;
  }

  if (input.action === "REJECT") {
    if (reqDoc.status !== "PENDING" && reqDoc.status !== "APPROVED") {
      throw new HttpError(
        400,
        "Fulfilled or already rejected requests cannot be rejected.",
        "INVALID_TRANSITION"
      );
    }
    if (!input.adminRemarks?.trim()) {
      throw new HttpError(
        400,
        "Provide a rejection reason in admin remarks.",
        "REASON_REQUIRED"
      );
    }
    reqDoc.status = "REJECTED";
    reqDoc.adminRemarks = input.adminRemarks.trim();
    reqDoc.reviewedBy = new Types.ObjectId(ctx.user.id);
    reqDoc.reviewedByName = ctx.user.name;
    reqDoc.reviewedAt = new Date();
    await reqDoc.save();

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: reqDoc.branchId.toString(),
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "INVENTORY_REQUEST_REJECTED",
      entityType: "InventoryRequest",
      entityId: reqDoc._id.toString(),
      summary: `${ctx.user.name} rejected inventory request ${reqDoc.requestNumber}: ${reqDoc.adminRemarks}`,
    });

    return reqDoc;
  }

  // FULFILL — increases stock ONLY here and prevents duplicate fulfillment atomically
  const receivedQty = input.receivedQuantity ?? reqDoc.requestedQuantity;
  if (receivedQty <= 0) {
    throw new HttpError(
      400,
      "Confirmed received quantity must be greater than zero.",
      "INVALID_QTY"
    );
  }

  const fulfilled = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const locked = await InventoryRequest.findOneAndUpdate(
      {
        _id: reqDoc._id,
        organizationId: orgObjId,
        status: "APPROVED",
        stockMovementId: null,
      },
      {
        $set: {
          status: "FULFILLED",
          receivedQuantity: receivedQty,
          fulfilledBy: new Types.ObjectId(ctx.user.id),
          fulfilledByName: ctx.user.name,
          fulfilledAt: new Date(),
          ...(input.adminRemarks ? { adminRemarks: input.adminRemarks } : {}),
        },
      },
      { new: true, ...opts }
    );

    if (!locked) {
      throw new HttpError(
        409,
        "Request must be in APPROVED status and not previously fulfilled.",
        "DUPLICATE_OR_INVALID_FULFILLMENT"
      );
    }

    let movementId: Types.ObjectId | null = null;
    if (locked.productId) {
      const product = await Product.findOne(
        { _id: locked.productId, organizationId: orgObjId },
        null,
        opts
      ).lean();

      if (product) {
        const variation = locked.variationId
          ? product.variations.find(
              (v) => v._id.toString() === locked.variationId!.toString()
            )
          : null;

        const { movement } = await applyBranchStockMovement({
          organizationId: ctx.organizationId,
          branchId: locked.branchId.toString(),
          productId: product._id.toString(),
          productName: product.name,
          variationId: variation ? variation._id.toString() : null,
          variationName: variation ? variation.name : null,
          sku: variation ? variation.sku : product.sku,
          minStockLevel: variation
            ? variation.minStockLevel
            : product.minStockLevel,
          movementType: "INVENTORY_REQUEST_FULFILLMENT",
          quantity: receivedQty,
          referenceType: "INVENTORY_REQUEST",
          referenceId: locked._id.toString(),
          referenceNumber: locked.requestNumber,
          performedBy: ctx.user.id,
          performedByName: ctx.user.name,
          reason: `Fulfilled request ${locked.requestNumber} (${receivedQty} received)`,
          session,
        });
        movementId = movement._id;
      }
    }

    if (movementId) {
      locked.stockMovementId = movementId;
      await locked.save(opts);
    }

    return locked;
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: fulfilled.branchId.toString(),
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "INVENTORY_REQUEST_FULFILLED",
    entityType: "InventoryRequest",
    entityId: fulfilled._id.toString(),
    summary: `${ctx.user.name} confirmed receipt of ${receivedQty} for ${fulfilled.requestNumber} (${fulfilled.productName}).`,
  });

  return fulfilled;
}
