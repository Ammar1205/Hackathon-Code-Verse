import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  resolveAuthorizedBranchFilter,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { draftInputSchema } from "@/lib/validators-stage2";
import { Branch, CustomerOrderRequest, OrderDraft } from "@/models";
import { createOrderDraft } from "@/services/order.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["order_drafts", "pos_terminal", "tables"],
      "canView"
    );
    await connectDB();

    const { searchParams } = new URL(request.url);
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );
    const status = searchParams.get("status") || "ACTIVE";
    const search = searchParams.get("search")?.trim();

    const filter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) filter.branchId = { $in: branchFilter };
    if (status !== "ALL") filter.status = status;
    if (search) {
      filter.$or = [
        { draftNumber: { $regex: search, $options: "i" } },
        { tableNumber: { $regex: search, $options: "i" } },
        { createdByName: { $regex: search, $options: "i" } },
        { notes: { $regex: search, $options: "i" } },
      ];
    }

    const pendingQrFilter: Record<string, unknown> = {
      organizationId: orgObjId,
      status: "PENDING_REVIEW",
    };
    if (branchFilter) pendingQrFilter.branchId = { $in: branchFilter };

    const [drafts, pendingQrRequests, branches] = await Promise.all([
      OrderDraft.find(filter).sort({ updatedAt: -1 }).limit(100).lean(),
      CustomerOrderRequest.find(pendingQrFilter)
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
    ]);

    const branchMap = new Map(
      branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
    );

    return NextResponse.json({
      drafts: drafts.map((d) => ({
        id: d._id.toString(),
        draftNumber: d.draftNumber,
        branchId: d.branchId.toString(),
        branchName: branchMap.get(d.branchId.toString()) ?? "Branch",
        shiftId: d.shiftId ? d.shiftId.toString() : null,
        tableId: d.tableId ? d.tableId.toString() : null,
        tableNumber: d.tableNumber,
        orderType: d.orderType,
        source: d.source,
        items: d.items.map((i) => ({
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
        discountId: d.discountId ? d.discountId.toString() : null,
        discountName: d.discountName,
        subtotalMinor: d.subtotalMinor,
        discountAmountMinor: d.discountAmountMinor,
        totalMinor: d.totalMinor,
        notes: d.notes,
        status: d.status,
        createdByName: d.createdByName,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      })),
      pendingQrRequests: pendingQrRequests.map((q) => ({
        id: q._id.toString(),
        referenceNumber: q.referenceNumber,
        branchName: branchMap.get(q.branchId.toString()) ?? "Branch",
        tableId: q.tableId ? q.tableId.toString() : null,
        tableNumber: q.tableNumber,
        targetDraftId: q.targetDraftId ? q.targetDraftId.toString() : null,
        items: q.items.map((i) => ({
          productName: i.productName,
          variationName: i.variationName,
          quantity: i.quantity,
          unitPriceMinor: i.unitPriceMinor,
          lineTotalMinor: i.lineTotalMinor,
        })),
        subtotalMinor: q.subtotalMinor,
        customerNotes: q.customerNotes,
        createdAt: q.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["order_drafts", "pos_terminal"],
      "canCreate"
    );
    const body = await request.json();
    const parsed = draftInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid draft payload.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);
    const draft = await createOrderDraft(ctx, { ...parsed.data, branchId });

    return NextResponse.json(
      {
        id: draft._id.toString(),
        draftNumber: draft.draftNumber,
        totalMinor: draft.totalMinor,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
