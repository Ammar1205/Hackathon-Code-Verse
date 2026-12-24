import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireModuleAccess,
} from "@/lib/tenant";
import { discountInputSchema } from "@/lib/validators-stage2";
import { toMinor } from "@/lib/money";
import { Discount } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["discounts", "pos_terminal"],
      "canView"
    );
    await connectDB();

    const { searchParams } = new URL(request.url);
    const activeOnly = searchParams.get("activeOnly") === "true";

    const filter: Record<string, unknown> = {
      organizationId: new Types.ObjectId(ctx.organizationId),
    };
    if (activeOnly) {
      const now = new Date();
      filter.status = "ACTIVE";
      filter.$and = [
        { $or: [{ startDate: null }, { startDate: { $lte: now } }] },
        { $or: [{ endDate: null }, { endDate: { $gte: now } }] },
      ];
    }

    const discounts = await Discount.find(filter).sort({ createdAt: -1 }).lean();

    return NextResponse.json({
      discounts: discounts.map((d) => ({
        id: d._id.toString(),
        name: d.name,
        type: d.type,
        value: d.value,
        startDate: d.startDate ? d.startDate.toISOString() : null,
        endDate: d.endDate ? d.endDate.toISOString() : null,
        minOrderAmountMinor: d.minOrderAmountMinor,
        status: d.status,
        createdAt: d.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("discounts", "canCreate");
    const body = await request.json();
    const parsed = discountInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid discount details.",
        "VALIDATION_ERROR"
      );
    }

    if (parsed.data.type === "PERCENTAGE" && parsed.data.value > 100) {
      throw new HttpError(
        400,
        "Percentage discount cannot exceed 100%.",
        "INVALID_PERCENTAGE"
      );
    }

    await connectDB();
    const created = await Discount.create({
      organizationId: new Types.ObjectId(ctx.organizationId),
      name: parsed.data.name,
      type: parsed.data.type,
      value: parsed.data.value,
      startDate: parsed.data.startDate ? new Date(parsed.data.startDate) : null,
      endDate: parsed.data.endDate ? new Date(parsed.data.endDate) : null,
      minOrderAmountMinor: toMinor(parsed.data.minOrderAmount ?? 0),
      status: parsed.data.status,
      createdBy: new Types.ObjectId(ctx.user.id),
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "DISCOUNT_CREATED",
      entityType: "Discount",
      entityId: created._id.toString(),
      summary: `${ctx.user.name} created discount "${created.name}".`,
    });

    return NextResponse.json({ id: created._id.toString() }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
