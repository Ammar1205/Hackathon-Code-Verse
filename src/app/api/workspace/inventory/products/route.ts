import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireModuleAccess,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { productInputSchema } from "@/lib/validators-stage2";
import { toMinor } from "@/lib/money";
import { runWithOptionalTransaction, sessionOpts } from "@/lib/transactions";
import { Product, ProductCategory, ProductUnit } from "@/models";
import {
  applyBranchStockMovement,
  assertUniqueSkusInOrg,
  getInventoryProductsDashboard,
} from "@/services/inventory.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      [
        "products",
        "pos_terminal",
        "inventory_requests",
        "vendors",
        "stock_movements",
        "digital_menu",
      ],
      "canView"
    );
    await connectDB();

    const { searchParams } = new URL(request.url);
    const requestedBranchId = searchParams.get("branchId");
    let branchId: string | null = null;
    if (requestedBranchId && requestedBranchId !== "ALL") {
      branchId = await resolveAuthorizedBranchId(ctx, requestedBranchId);
    } else if (ctx.user.role === "TEAM_MEMBER" && ctx.user.branchIds.length > 0) {
      branchId = ctx.user.branchIds[0];
    }

    const data = await getInventoryProductsDashboard({
      organizationId: ctx.organizationId,
      branchId,
      search: searchParams.get("search") || undefined,
      categoryId: searchParams.get("categoryId") || undefined,
      stockStatus: searchParams.get("stockStatus") || undefined,
      status: searchParams.get("status") || undefined,
      page: Number(searchParams.get("page") || 1),
      limit: Number(searchParams.get("limit") || 20),
    });

    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    // Strictly enforces canCreate on "products" (team members cannot create products unless explicitly granted)
    const ctx = await requireModuleAccess("products", "canCreate");
    const body = await request.json();
    const parsed = productInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid product details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const data = parsed.data;

    if (data.hasVariations && data.variations.length === 0) {
      throw new HttpError(
        400,
        "Add at least one variation when variation mode is enabled.",
        "VARIATIONS_REQUIRED"
      );
    }

    // Validate category & unit belong to this organization
    const [cat, unit] = await Promise.all([
      ProductCategory.findOne({
        _id: new Types.ObjectId(data.categoryId),
        organizationId: orgObjId,
      }).lean(),
      ProductUnit.findOne({
        _id: new Types.ObjectId(data.unitId),
        organizationId: orgObjId,
      }).lean(),
    ]);
    if (!cat) {
      throw new HttpError(404, "Selected category not found.", "INVALID_CATEGORY");
    }
    if (!unit) {
      throw new HttpError(404, "Selected unit not found.", "INVALID_UNIT");
    }

    const allSkus = [data.sku, ...data.variations.map((v) => v.sku)];
    await assertUniqueSkusInOrg(ctx.organizationId, allSkus);

    const stockBranchId = await resolveAuthorizedBranchId(ctx, data.branchId);

    const created = await runWithOptionalTransaction(async (session) => {
      const opts = sessionOpts(session);
      const variationsPayload = data.hasVariations
        ? data.variations.map((v) => ({
            _id: new Types.ObjectId(),
            name: v.name,
            sku: v.sku.toUpperCase(),
            unitId:
              v.unitId && Types.ObjectId.isValid(v.unitId)
                ? new Types.ObjectId(v.unitId)
                : unit._id,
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
          }))
        : [];

      const [product] = await Product.create(
        [
          {
            organizationId: orgObjId,
            branchId:
              data.branchId && Types.ObjectId.isValid(data.branchId)
                ? new Types.ObjectId(stockBranchId)
                : null,
            sku: data.sku.toUpperCase(),
            name: data.name,
            categoryId: cat._id,
            unitId: unit._id,
            description: data.description,
            imageUrl: data.imageUrl ?? null,
            hasVariations: data.hasVariations,
            purchasePriceMinor: data.hasVariations
              ? Math.min(...variationsPayload.map((v) => v.purchasePriceMinor))
              : toMinor(data.purchasePrice),
            salePriceMinor: data.hasVariations
              ? Math.min(...variationsPayload.map((v) => v.salePriceMinor))
              : toMinor(data.salePrice),
            minStockLevel: data.minStockLevel ?? 5,
            variations: variationsPayload,
            status: data.status ?? "ACTIVE",
            createdBy: new Types.ObjectId(ctx.user.id),
          },
        ],
        opts
      );

      // Record initial branch stock & movement entries
      if (data.hasVariations) {
        for (let i = 0; i < variationsPayload.length; i++) {
          const vDoc = variationsPayload[i];
          const initQty = data.variations[i]?.initialStock ?? 0;
          await applyBranchStockMovement({
            organizationId: ctx.organizationId,
            branchId: stockBranchId,
            productId: product._id.toString(),
            productName: product.name,
            variationId: vDoc._id.toString(),
            variationName: vDoc.name,
            sku: vDoc.sku,
            minStockLevel: vDoc.minStockLevel,
            movementType: "INITIAL_STOCK",
            quantity: initQty,
            referenceType: "PRODUCT_CREATE",
            referenceId: product._id.toString(),
            referenceNumber: vDoc.sku,
            performedBy: ctx.user.id,
            performedByName: ctx.user.name,
            reason: "Initial stock on product creation",
            session,
          });
        }
      } else {
        await applyBranchStockMovement({
          organizationId: ctx.organizationId,
          branchId: stockBranchId,
          productId: product._id.toString(),
          productName: product.name,
          variationId: null,
          variationName: null,
          sku: product.sku,
          minStockLevel: product.minStockLevel,
          movementType: "INITIAL_STOCK",
          quantity: data.initialStock ?? 0,
          referenceType: "PRODUCT_CREATE",
          referenceId: product._id.toString(),
          referenceNumber: product.sku,
          performedBy: ctx.user.id,
          performedByName: ctx.user.name,
          reason: "Initial stock on product creation",
          session,
        });
      }

      return product;
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: stockBranchId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "PRODUCT_CREATED",
      entityType: "Product",
      entityId: created._id.toString(),
      summary: `${ctx.user.name} added product "${created.name}" (${created.sku}).`,
    });

    return NextResponse.json(
      { id: created._id.toString(), sku: created.sku, name: created.name },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
