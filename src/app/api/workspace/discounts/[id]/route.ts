import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireModuleAccess } from "@/lib/tenant";
import { discountInputSchema } from "@/lib/validators-stage2";
import { toMinor } from "@/lib/money";
import { Discount } from "@/models";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("discounts", "canEdit");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid discount ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = discountInputSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid discount update.",
        "VALIDATION_ERROR"
      );
    }

    if (
      parsed.data.type === "PERCENTAGE" &&
      parsed.data.value !== undefined &&
      parsed.data.value > 100
    ) {
      throw new HttpError(400, "Percentage discount cannot exceed 100%.", "INVALID_PERCENTAGE");
    }

    const updateFields: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updateFields.name = parsed.data.name;
    if (parsed.data.type !== undefined) updateFields.type = parsed.data.type;
    if (parsed.data.value !== undefined) updateFields.value = parsed.data.value;
    if (parsed.data.status !== undefined) updateFields.status = parsed.data.status;
    if (parsed.data.startDate !== undefined) {
      updateFields.startDate = parsed.data.startDate
        ? new Date(parsed.data.startDate)
        : null;
    }
    if (parsed.data.endDate !== undefined) {
      updateFields.endDate = parsed.data.endDate
        ? new Date(parsed.data.endDate)
        : null;
    }
    if (parsed.data.minOrderAmount !== undefined) {
      updateFields.minOrderAmountMinor = toMinor(parsed.data.minOrderAmount);
    }

    await connectDB();
    const updated = await Discount.findOneAndUpdate(
      {
        _id: new Types.ObjectId(id),
        organizationId: new Types.ObjectId(ctx.organizationId),
      },
      { $set: updateFields },
      { new: true }
    ).lean();
    if (!updated) {
      throw new HttpError(404, "Discount not found.", "NOT_FOUND");
    }

    return NextResponse.json({ id: updated._id.toString(), success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("discounts", "canDelete");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid discount ID.", "INVALID_ID");
    }

    await connectDB();
    const deleted = await Discount.findOneAndDelete({
      _id: new Types.ObjectId(id),
      organizationId: new Types.ObjectId(ctx.organizationId),
    }).lean();
    if (!deleted) {
      throw new HttpError(404, "Discount not found.", "NOT_FOUND");
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
