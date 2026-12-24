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
import { tableInputSchema } from "@/lib/validators-stage2";
import { OrderDraft, Table } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["tables", "pos_terminal", "order_drafts", "digital_menu"],
      "canView"
    );
    await connectDB();

    const { searchParams } = new URL(request.url);
    const branchId = await resolveAuthorizedBranchId(
      ctx,
      searchParams.get("branchId")
    );
    const orgObjId = new Types.ObjectId(ctx.organizationId);

    const tables = await Table.find({
      organizationId: orgObjId,
      branchId: new Types.ObjectId(branchId),
    })
      .sort({ tableNumber: 1 })
      .lean();

    const activeDraftIds = tables
      .map((t) => t.activeDraftId)
      .filter((id): id is Types.ObjectId => Boolean(id));

    const activeDrafts =
      activeDraftIds.length > 0
        ? await OrderDraft.find({
            _id: { $in: activeDraftIds },
            organizationId: orgObjId,
            status: "ACTIVE",
          })
            .select("_id draftNumber totalMinor items source createdAt")
            .lean()
        : [];
    const draftMap = new Map(activeDrafts.map((d) => [d._id.toString(), d]));

    return NextResponse.json({
      branchId,
      tables: tables.map((t) => {
        const draft = t.activeDraftId
          ? draftMap.get(t.activeDraftId.toString()) ?? null
          : null;
        return {
          id: t._id.toString(),
          branchId: t.branchId.toString(),
          tableNumber: t.tableNumber,
          name: t.name,
          capacity: t.capacity,
          status: t.status,
          occupancyStatus: draft ? "OCCUPIED" : "AVAILABLE",
          activeDraftId: draft ? draft._id.toString() : null,
          activeDraft: draft
            ? {
                id: draft._id.toString(),
                draftNumber: draft.draftNumber,
                totalMinor: draft.totalMinor,
                itemCount: draft.items.reduce((s, i) => s + i.quantity, 0),
                source: draft.source,
                createdAt: draft.createdAt.toISOString(),
              }
            : null,
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("tables", "canCreate");
    const body = await request.json();
    const parsed = tableInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid table details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);

    const created = await Table.create({
      organizationId: new Types.ObjectId(ctx.organizationId),
      branchId: new Types.ObjectId(branchId),
      tableNumber: parsed.data.tableNumber,
      name: parsed.data.name,
      capacity: parsed.data.capacity,
      status: parsed.data.status,
      occupancyStatus: "AVAILABLE",
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "TABLE_CREATED",
      entityType: "Table",
      entityId: created._id.toString(),
      summary: `${ctx.user.name} added table ${created.tableNumber} (${created.name}).`,
    });

    return NextResponse.json({ id: created._id.toString() }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
