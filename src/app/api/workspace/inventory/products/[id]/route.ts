import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireModuleAccess,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { productInputSchema } from "@/lib/validators-stage2";
import { toMinor } from "@/lib/money";
import {
  Branch,
  BranchStock,
  Order,
  Product,
  ProductCategory,
  ProductUnit,
  StockMovement,
} from "@/models";
import {
  applyBranchStockMovement,
  assertUniqueSkusInOrg,
} from "@/services/inventory.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("products", "canView");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid product ID.", "INVALID_ID");
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const prodObjId = new Types.ObjectId(id);

    const [product, stocks, movements, branches, category, units] =
      await Promise.all([
        Product.findOne({ _id: prodObjId, organizationId: orgObjId }).lean(),
        BranchStock.find({
          organizationId: orgObjId,
          productId: prodObjId,
        }).lean(),
        StockMovement.find({
          organizationId: orgObjId,
          productId: prodObjId,
        })
          .sort({ createdAt: -1 })
          .limit(25)
          .lean(),
        Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
        ProductCategory.find({ organizationId: orgObjId })
          .select("_id name")
          .lean(),
        ProductUnit.find({ organizationId: orgObjId })
          .select("_id name symbol")
          .lean(),
      ]);

    if (!product) {
      throw new HttpError(404, "Product not found.", "NOT_FOUND");
    }

    const branchMap = new Map(
      branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
    );
    const catMap = new Map(category.map((c) => [c._id.toString(), c.name]));
    const unitMap = new Map(
      units.map((u) => [u._id.toString(), { name: u.name, symbol: u.symbol }])
    );

    const baseUnit = unitMap.get(product.unitId.toString()) ?? {
      name: "Unit",
      symbol: "u",
    };

    return NextResponse.json({
      product: {
        id: product._id.toString(),
        sku: product.sku,
        name: product.name,
        categoryId: product.categoryId.toString(),
        categoryName: catMap.get(product.categoryId.toString()) ?? "General",
        unitId: product.unitId.toString(),
        unitName: baseUnit.name,
        unitSymbol: baseUnit.symbol,
        description: product.description,
        imageUrl: product.imageUrl,
        hasVariations: product.hasVariations,
        purchasePriceMinor: product.purchasePriceMinor,
        salePriceMinor: product.salePriceMinor,
        minStockLevel: product.minStockLevel,
        status: product.status,
        variations: product.variations.map((v) => ({
          id: v._id.toString(),
          name: v.name,
          sku: v.sku,
          unitId: v.unitId ? v.unitId.toString() : product.unitId.toString(),
          unitSymbol: v.unitId
            ? unitMap.get(v.unitId.toString())?.symbol ?? baseUnit.symbol
            : baseUnit.symbol,
          purchasePriceMinor: v.purchasePriceMinor,
          salePriceMinor: v.salePriceMinor,
          minStockLevel: v.minStockLevel,
          imageUrl: v.imageUrl,
          status: v.status,
        })),
        createdAt: product.createdAt.toISOString(),
        updatedAt: product.updatedAt.toISOString(),
      },
      branchStocks: stocks.map((s) => ({
        id: s._id.toString(),
        branchId: s.branchId.toString(),
        branchName: branchMap.get(s.branchId.toString()) ?? "Branch",
        variationId: s.variationId ? s.variationId.toString() : null,
        quantity: s.quantity,
        minStockLevel: s.minStockLevel,
      })),
      recentMovements: movements.map((m) => ({
        id: m._id.toString(),
        branchName: branchMap.get(m.branchId.toString()) ?? "Branch",
        variationName: m.variationName,
        quantity: m.quantity,
        movementType: m.movementType,
        previousQuantity: m.previousQuantity,
        newQuantity: m.newQuantity,
        referenceNumber: m.referenceNumber,
        performedByName: m.performedByName,
        reason: m.reason,
        createdAt: m.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("products", "canEdit");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid product ID.", "INVALID_ID");
    }

    const body = await request.json();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    await connectDB();

    const existing = await Product.findOne({
      _id: new Types.ObjectId(id),
      organizationId: orgObjId,
    });
    if (!existing) {
      throw new HttpError(404, "Product not found.", "NOT_FOUND");
    }

    // Lightweight status toggle
    if (Object.keys(body).length === 1 && (body.status === "ACTIVE" || body.status === "INACTIVE")) {
      existing.status = body.status;
      await existing.save();
      await writeAuditLog({
        organizationId: ctx.organizationId,
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        actorRole: ctx.user.role,
        action: "PRODUCT_STATUS_UPDATED",
        entityType: "Product",
        entityId: id,
        summary: `${ctx.user.name} set product "${existing.name}" to ${existing.status}.`,
      });
      return NextResponse.json({ id, status: existing.status });
    }

    const parsed = productInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid product update.",
        "VALIDATION_ERROR"
      );
    }

    const data = parsed.data;
    const allSkus = [data.sku, ...data.variations.map((v) => v.sku)];
    await assertUniqueSkusInOrg(ctx.organizationId, allSkus, id);

    const existingVarMap = new Map(
      existing.variations.map((v) => [v._id.toString(), v])
    );

    const newVariations: typeof existing.variations = [];
    const addedVariationsToSeedStock: Array<{
      id: string;
      name: string;
      sku: string;
      initQty: number;
      minStock: number;
    }> = [];

    if (data.hasVariations) {
      for (const v of data.variations) {
        const existingVar = v.id ? existingVarMap.get(v.id) : undefined;
        const vid = existingVar ? existingVar._id : new Types.ObjectId();
        newVariations.push({
          _id: vid,
          name: v.name,
          sku: v.sku.toUpperCase(),
          unitId:
            v.unitId && Types.ObjectId.isValid(v.unitId)
              ? new Types.ObjectId(v.unitId)
              : new Types.ObjectId(data.unitId),
          purchasePriceMinor: toMinor(v.purchasePrice),
          salePriceMinor: toMinor(v.salePrice),
          minStockLevel: v.minStockLevel ?? 5,
          imageUrl: v.imageUrl ?? null,
          status: v.status ?? "ACTIVE",
          conversionFactor: v.conversionFactor ?? null,
          baseUnitId:
            v.baseUnitId && Types.ObjectId.isValid(v.baseUnitId)
              ? new Types.ObjectId(v.baseUnitId)
              : null,
        });
        if (!existingVar) {
          addedVariationsToSeedStock.push({
            id: vid.toString(),
            name: v.name,
            sku: v.sku.toUpperCase(),
            initQty: v.initialStock ?? 0,
            minStock: v.minStockLevel ?? 5,
          });
        }
      }
    }

    existing.sku = data.sku.toUpperCase();
    existing.name = data.name;
    existing.categoryId = new Types.ObjectId(data.categoryId);
    existing.unitId = new Types.ObjectId(data.unitId);
    existing.description = data.description;
    existing.imageUrl = data.imageUrl ?? null;
    existing.hasVariations = data.hasVariations;
    existing.minStockLevel = data.minStockLevel ?? 5;
    existing.status = data.status ?? existing.status;
    existing.variations = newVariations;
    existing.purchasePriceMinor = data.hasVariations && newVariations.length > 0
      ? Math.min(...newVariations.map((v) => v.purchasePriceMinor))
      : toMinor(data.purchasePrice);
    existing.salePriceMinor = data.hasVariations && newVariations.length > 0
      ? Math.min(...newVariations.map((v) => v.salePriceMinor))
      : toMinor(data.salePrice);

    await existing.save();

    // Update minStockLevel on BranchStock for simple products
    if (!data.hasVariations) {
      await BranchStock.updateMany(
        {
          organizationId: orgObjId,
          productId: existing._id,
          variationId: null,
        },
        { $set: { minStockLevel: existing.minStockLevel } }
      );
    }

    if (addedVariationsToSeedStock.length > 0) {
      const targetBranchId = await resolveAuthorizedBranchId(ctx, data.branchId);
      for (const added of addedVariationsToSeedStock) {
        await applyBranchStockMovement({
          organizationId: ctx.organizationId,
          branchId: targetBranchId,
          productId: existing._id.toString(),
          productName: existing.name,
          variationId: added.id,
          variationName: added.name,
          sku: added.sku,
          minStockLevel: added.minStock,
          movementType: "INITIAL_STOCK",
          quantity: added.initQty,
          referenceType: "VARIATION_CREATED",
          referenceId: existing._id.toString(),
          referenceNumber: added.sku,
          performedBy: ctx.user.id,
          performedByName: ctx.user.name,
          reason: "Initial stock for newly added variation",
          session: null,
        });
      }
    }

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "PRODUCT_UPDATED",
      entityType: "Product",
      entityId: existing._id.toString(),
      summary: `${ctx.user.name} updated product "${existing.name}" (${existing.sku}).`,
    });

    return NextResponse.json({ id: existing._id.toString(), success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("products", "canDelete");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid product ID.", "INVALID_ID");
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const prodObjId = new Types.ObjectId(id);

    const hasSales = await Order.countDocuments({
      organizationId: orgObjId,
      "items.productId": prodObjId,
    });

    if (hasSales > 0) {
      throw new HttpError(
        409,
        "Products with historical sales cannot be deleted to preserve financial history. Deactivate the product instead.",
        "PRODUCT_HAS_HISTORY"
      );
    }

    const deleted = await Product.findOneAndDelete({
      _id: prodObjId,
      organizationId: orgObjId,
    }).lean();
    if (!deleted) {
      throw new HttpError(404, "Product not found.", "NOT_FOUND");
    }

    await BranchStock.deleteMany({
      organizationId: orgObjId,
      productId: prodObjId,
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "PRODUCT_DELETED",
      entityType: "Product",
      entityId: id,
      summary: `${ctx.user.name} safely deleted product "${deleted.name}" (${deleted.sku}).`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
