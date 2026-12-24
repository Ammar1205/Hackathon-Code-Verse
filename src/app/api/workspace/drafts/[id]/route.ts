import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
} from "@/lib/tenant";
import { draftInputSchema } from "@/lib/validators-stage2";
import { OrderDraft } from "@/models";
import { cancelOrderDraft, updateOrderDraft } from "@/services/order.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["order_drafts", "pos_terminal", "tables"],
      "canView"
    );
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid draft ID.", "INVALID_ID");
    }

    await connectDB();
    const draft = await OrderDraft.findOne({
      _id: new Types.ObjectId(id),
      organizationId: new Types.ObjectId(ctx.organizationId),
    }).lean();
    if (!draft) {
      throw new HttpError(404, "Draft not found.", "NOT_FOUND");
    }

    return NextResponse.json({
      draft: {
        id: draft._id.toString(),
        draftNumber: draft.draftNumber,
        branchId: draft.branchId.toString(),
        tableId: draft.tableId ? draft.tableId.toString() : null,
        tableNumber: draft.tableNumber,
        orderType: draft.orderType,
        source: draft.source,
        items: draft.items.map((i) => ({
          productId: i.productId.toString(),
          productName: i.productName,
          variationId: i.variationId ? i.variationId.toString() : null,
          variationName: i.variationName,
          sku: i.sku,
          unitSymbol: i.unitSymbol,
          quantity: i.quantity,
          unitPriceMinor: i.unitPriceMinor,
          lineTotalMinor: i.lineTotalMinor,
        })),
        discountId: draft.discountId ? draft.discountId.toString() : null,
        discountName: draft.discountName,
        subtotalMinor: draft.subtotalMinor,
        discountAmountMinor: draft.discountAmountMinor,
        totalMinor: draft.totalMinor,
        notes: draft.notes,
        status: draft.status,
      },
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
    const ctx = await requireAnyModuleAccess(
      ["order_drafts", "pos_terminal"],
      "canEdit"
    );
    const { id } = await context.params;
    const body = await request.json();
    const parsed = draftInputSchema.partial().safeParse(body);
    if (!parsed.success || !parsed.data.items || parsed.data.items.length === 0) {
      throw new HttpError(
        400,
        parsed.success
          ? "Cart items are required."
          : parsed.error.issues[0]?.message || "Invalid draft update.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const updated = await updateOrderDraft(ctx, id, {
      orderType: parsed.data.orderType,
      tableId: parsed.data.tableId,
      discountId: parsed.data.discountId,
      notes: parsed.data.notes,
      items: parsed.data.items,
    });

    return NextResponse.json({
      id: updated._id.toString(),
      draftNumber: updated.draftNumber,
      totalMinor: updated.totalMinor,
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
    const ctx = await requireAnyModuleAccess(
      ["order_drafts", "pos_terminal"],
      "canEdit"
    );
    const { id } = await context.params;
    await connectDB();
    await cancelOrderDraft(ctx, id);
    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
