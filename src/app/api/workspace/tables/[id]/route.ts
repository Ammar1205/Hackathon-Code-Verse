import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireModuleAccess } from "@/lib/tenant";
import { tableInputSchema } from "@/lib/validators-stage2";
import { Table } from "@/models";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("tables", "canEdit");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid table ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = tableInputSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid table update.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const updated = await Table.findOneAndUpdate(
      {
        _id: new Types.ObjectId(id),
        organizationId: new Types.ObjectId(ctx.organizationId),
      },
      {
        $set: {
          ...(parsed.data.tableNumber !== undefined
            ? { tableNumber: parsed.data.tableNumber }
            : {}),
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(parsed.data.capacity !== undefined
            ? { capacity: parsed.data.capacity }
            : {}),
          ...(parsed.data.status !== undefined
            ? { status: parsed.data.status }
            : {}),
        },
      },
      { new: true }
    ).lean();
    if (!updated) {
      throw new HttpError(404, "Table not found.", "NOT_FOUND");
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
    const ctx = await requireModuleAccess("tables", "canDelete");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid table ID.", "INVALID_ID");
    }

    await connectDB();
    const table = await Table.findOne({
      _id: new Types.ObjectId(id),
      organizationId: new Types.ObjectId(ctx.organizationId),
    });
    if (!table) {
      throw new HttpError(404, "Table not found.", "NOT_FOUND");
    }
    if (table.occupancyStatus === "OCCUPIED" && table.activeDraftId) {
      throw new HttpError(
        409,
        "Cannot delete an occupied table with an active draft. Finalize or cancel the draft first.",
        "TABLE_OCCUPIED"
      );
    }

    await table.deleteOne();
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
