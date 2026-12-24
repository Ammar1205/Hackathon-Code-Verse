import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireModuleAccess,
  resolveAuthorizedBranchFilter,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { stockAdjustmentSchema } from "@/lib/validators-stage2";
import { Branch, Product, StockMovement } from "@/models";
import { applyBranchStockMovement } from "@/services/inventory.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireModuleAccess("stock_movements", "canView");
    await connectDB();

    const { searchParams } = new URL(request.url);
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );
    const movementType = searchParams.get("movementType");
    const search = searchParams.get("search")?.trim();
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 25)));

    const filter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) filter.branchId = { $in: branchFilter };
    if (movementType && movementType !== "ALL") filter.movementType = movementType;
    if (search) {
      filter.$or = [
        { productName: { $regex: search, $options: "i" } },
        { sku: { $regex: search, $options: "i" } },
        { referenceNumber: { $regex: search, $options: "i" } },
        { reason: { $regex: search, $options: "i" } },
      ];
    }

    const [total, movements, branches] = await Promise.all([
      StockMovement.countDocuments(filter),
      StockMovement.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
    ]);

    const branchMap = new Map(
      branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
    );

    return NextResponse.json({
      movements: movements.map((m) => ({
        id: m._id.toString(),
        branchId: m.branchId.toString(),
        branchName: branchMap.get(m.branchId.toString()) ?? "Branch",
        productId: m.productId.toString(),
        productName: m.productName,
        variationId: m.variationId ? m.variationId.toString() : null,
        variationName: m.variationName,
        sku: m.sku,
        quantity: m.quantity,
        movementType: m.movementType,
        previousQuantity: m.previousQuantity,
        newQuantity: m.newQuantity,
        referenceType: m.referenceType,
        referenceNumber: m.referenceNumber,
        performedByName: m.performedByName,
        reason: m.reason,
        createdAt: m.createdAt.toISOString(),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    // Only users explicitly authorized to edit stock movements (or Admins) may directly adjust stock
    const ctx = await requireModuleAccess("stock_movements", "canCreate");
    const body = await request.json();
    const parsed = stockAdjustmentSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid stock adjustment.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);

    if (!Types.ObjectId.isValid(parsed.data.productId)) {
      throw new HttpError(400, "Invalid product ID.", "INVALID_PRODUCT");
    }

    const product = await Product.findOne({
      _id: new Types.ObjectId(parsed.data.productId),
      organizationId: orgObjId,
    }).lean();
    if (!product) {
      throw new HttpError(404, "Product not found.", "NOT_FOUND");
    }

    let variationId: string | null = null;
    let variationName: string | null = null;
    let sku = product.sku;
    let minStockLevel = product.minStockLevel;

    if (product.hasVariations) {
      if (!parsed.data.variationId) {
        throw new HttpError(
          400,
          "Select a variation to adjust stock for this product.",
          "VARIATION_REQUIRED"
        );
      }
      const variation = product.variations.find(
        (v) => v._id.toString() === parsed.data.variationId
      );
      if (!variation) {
        throw new HttpError(404, "Variation not found.", "VARIATION_NOT_FOUND");
      }
      variationId = variation._id.toString();
      variationName = variation.name;
      sku = variation.sku;
      minStockLevel = variation.minStockLevel;
    }

    const result = await applyBranchStockMovement({
      organizationId: ctx.organizationId,
      branchId,
      productId: product._id.toString(),
      productName: product.name,
      variationId,
      variationName,
      sku,
      minStockLevel,
      movementType: parsed.data.movementType,
      quantity: parsed.data.quantity,
      referenceType: "MANUAL_ADJUSTMENT",
      referenceNumber: `ADJ-${Date.now().toString().slice(-6)}`,
      performedBy: ctx.user.id,
      performedByName: ctx.user.name,
      reason: parsed.data.reason,
      session: null,
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "STOCK_MOVEMENT_RECORDED",
      entityType: "StockMovement",
      entityId: result.movement._id.toString(),
      summary: `${ctx.user.name} recorded ${parsed.data.movementType} for ${product.name}${
        variationName ? ` (${variationName})` : ""
      }: ${result.previousQuantity} -> ${result.newQuantity}.`,
    });

    return NextResponse.json(
      {
        previousQuantity: result.previousQuantity,
        newQuantity: result.newQuantity,
        movementId: result.movement._id.toString(),
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
