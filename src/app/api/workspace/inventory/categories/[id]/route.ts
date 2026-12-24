import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireModuleAccess } from "@/lib/tenant";
import { productCategorySchema } from "@/lib/validators-stage2";
import { Product, ProductCategory } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("product_categories", "canEdit");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid category ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = productCategorySchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid category update.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const updated = await ProductCategory.findOneAndUpdate(
      {
        _id: new Types.ObjectId(id),
        organizationId: new Types.ObjectId(ctx.organizationId),
      },
      { $set: parsed.data },
      { new: true }
    ).lean();

    if (!updated) {
      throw new HttpError(404, "Category not found.", "NOT_FOUND");
    }

    return NextResponse.json({
      category: {
        id: updated._id.toString(),
        name: updated.name,
        description: updated.description,
        imageUrl: updated.imageUrl,
        status: updated.status,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("product_categories", "canDelete");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid category ID.", "INVALID_ID");
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const linkedProducts = await Product.countDocuments({
      organizationId: orgObjId,
      categoryId: new Types.ObjectId(id),
    });

    if (linkedProducts > 0) {
      throw new HttpError(
        409,
        `Cannot delete this category because ${linkedProducts} product(s) are assigned to it. Deactivate it or reassign those products first.`,
        "CATEGORY_IN_USE"
      );
    }

    const deleted = await ProductCategory.findOneAndDelete({
      _id: new Types.ObjectId(id),
      organizationId: orgObjId,
    }).lean();
    if (!deleted) {
      throw new HttpError(404, "Category not found.", "NOT_FOUND");
    }

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "CATEGORY_DELETED",
      entityType: "ProductCategory",
      entityId: id,
      summary: `${ctx.user.name} deleted category "${deleted.name}".`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
