import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireModuleAccess } from "@/lib/tenant";
import { productUnitSchema } from "@/lib/validators-stage2";
import { Product, ProductUnit } from "@/models";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("product_units", "canEdit");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid unit ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = productUnitSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid unit update.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const updated = await ProductUnit.findOneAndUpdate(
      {
        _id: new Types.ObjectId(id),
        organizationId: new Types.ObjectId(ctx.organizationId),
      },
      { $set: parsed.data },
      { new: true }
    ).lean();

    if (!updated) {
      throw new HttpError(404, "Product unit not found.", "NOT_FOUND");
    }

    return NextResponse.json({
      unit: {
        id: updated._id.toString(),
        name: updated.name,
        symbol: updated.symbol,
        description: updated.description,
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
    const ctx = await requireModuleAccess("product_units", "canDelete");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid unit ID.", "INVALID_ID");
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const inUse = await Product.countDocuments({
      organizationId: orgObjId,
      $or: [
        { unitId: new Types.ObjectId(id) },
        { "variations.unitId": new Types.ObjectId(id) },
      ],
    });
    if (inUse > 0) {
      throw new HttpError(
        409,
        `Cannot delete unit because ${inUse} product(s) use it. Deactivate it instead.`,
        "UNIT_IN_USE"
      );
    }

    const deleted = await ProductUnit.findOneAndDelete({
      _id: new Types.ObjectId(id),
      organizationId: orgObjId,
    }).lean();
    if (!deleted) {
      throw new HttpError(404, "Product unit not found.", "NOT_FOUND");
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
