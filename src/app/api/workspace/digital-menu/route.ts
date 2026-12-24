import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireModuleAccess } from "@/lib/tenant";
import { digitalMenuSettingsSchema } from "@/lib/validators-stage2";
import {
  Branch,
  DigitalMenuSettings,
  Product,
  ProductCategory,
  Table,
} from "@/models";
import { getOrCreateDigitalMenuSettings } from "@/services/digital-menu.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET() {
  try {
    const ctx = await requireModuleAccess("digital_menu", "canView");
    await connectDB();

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const [settings, categories, products, branches, tables] = await Promise.all([
      getOrCreateDigitalMenuSettings(ctx.organizationId),
      ProductCategory.find({ organizationId: orgObjId, status: "ACTIVE" })
        .sort({ name: 1 })
        .select("_id name")
        .lean(),
      Product.find({ organizationId: orgObjId, status: "ACTIVE" })
        .sort({ name: 1 })
        .select("_id name sku categoryId salePriceMinor hasVariations")
        .lean(),
      Branch.find({ organizationId: orgObjId, status: "ACTIVE" })
        .select("_id name code")
        .lean(),
      Table.find({ organizationId: orgObjId, status: "ACTIVE" })
        .sort({ tableNumber: 1 })
        .select("_id branchId tableNumber name")
        .lean(),
    ]);

    return NextResponse.json({
      settings: {
        enabled: settings.enabled,
        publicSlug: settings.publicSlug,
        tagline: settings.tagline,
        welcomeMessage: settings.welcomeMessage,
        visibleCategoryIds: settings.visibleCategoryIds.map((id) =>
          id.toString()
        ),
        visibleProductIds: settings.visibleProductIds.map((id) =>
          id.toString()
        ),
        showOutOfStock: settings.showOutOfStock,
        allowCustomerNotes: settings.allowCustomerNotes,
        defaultBranchId: settings.defaultBranchId
          ? settings.defaultBranchId.toString()
          : null,
      },
      categories: categories.map((c) => ({
        id: c._id.toString(),
        name: c.name,
      })),
      products: products.map((p) => ({
        id: p._id.toString(),
        name: p.name,
        sku: p.sku,
        categoryId: p.categoryId.toString(),
        salePriceMinor: p.salePriceMinor,
        hasVariations: p.hasVariations,
      })),
      branches: branches.map((b) => ({
        id: b._id.toString(),
        name: b.name,
        code: b.code,
      })),
      tables: tables.map((t) => ({
        id: t._id.toString(),
        branchId: t.branchId.toString(),
        tableNumber: t.tableNumber,
        name: t.name,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireModuleAccess("digital_menu", "canEdit");
    const body = await request.json();
    const parsed = digitalMenuSettingsSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid menu settings.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    await getOrCreateDigitalMenuSettings(ctx.organizationId);

    const updated = await DigitalMenuSettings.findOneAndUpdate(
      { organizationId: new Types.ObjectId(ctx.organizationId) },
      {
        $set: {
          enabled: parsed.data.enabled,
          tagline: parsed.data.tagline,
          welcomeMessage: parsed.data.welcomeMessage,
          visibleCategoryIds: parsed.data.visibleCategoryIds
            .filter((id) => Types.ObjectId.isValid(id))
            .map((id) => new Types.ObjectId(id)),
          visibleProductIds: parsed.data.visibleProductIds
            .filter((id) => Types.ObjectId.isValid(id))
            .map((id) => new Types.ObjectId(id)),
          showOutOfStock: parsed.data.showOutOfStock,
          allowCustomerNotes: parsed.data.allowCustomerNotes,
          defaultBranchId:
            parsed.data.defaultBranchId &&
            Types.ObjectId.isValid(parsed.data.defaultBranchId)
              ? new Types.ObjectId(parsed.data.defaultBranchId)
              : null,
          updatedBy: new Types.ObjectId(ctx.user.id),
        },
      },
      { new: true }
    ).lean();

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "DIGITAL_MENU_UPDATED",
      entityType: "DigitalMenuSettings",
      entityId: updated?._id.toString() ?? null,
      summary: `${ctx.user.name} updated Digital Menu settings (${parsed.data.enabled ? "Enabled" : "Disabled"}).`,
    });

    return NextResponse.json({ success: true, enabled: parsed.data.enabled });
  } catch (err) {
    return handleApiError(err);
  }
}
