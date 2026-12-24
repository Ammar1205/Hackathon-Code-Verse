import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireModuleAccess,
} from "@/lib/tenant";
import { vendorInputSchema } from "@/lib/validators-stage2";
import { PurchaseReceipt, Vendor } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["vendors", "inventory_requests"],
      "canView"
    );
    await connectDB();

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status");
    const orgObjId = new Types.ObjectId(ctx.organizationId);

    const filter: Record<string, unknown> = { organizationId: orgObjId };
    if (status && status !== "ALL") filter.status = status;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { companyName: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { contactPerson: { $regex: search, $options: "i" } },
      ];
    }

    const [vendors, receiptsAgg] = await Promise.all([
      Vendor.find(filter).sort({ createdAt: -1 }).lean(),
      PurchaseReceipt.aggregate([
        { $match: { organizationId: orgObjId, status: "CONFIRMED" } },
        {
          $group: {
            _id: "$vendorId",
            totalPurchaseMinor: { $sum: "$totalAmountMinor" },
            receiptsCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const aggMap = new Map(
      receiptsAgg.map((r) => [
        r._id.toString(),
        {
          totalPurchaseMinor: r.totalPurchaseMinor as number,
          receiptsCount: r.receiptsCount as number,
        },
      ])
    );

    return NextResponse.json({
      vendors: vendors.map((v) => {
        const stats = aggMap.get(v._id.toString()) ?? {
          totalPurchaseMinor: 0,
          receiptsCount: 0,
        };
        return {
          id: v._id.toString(),
          name: v.name,
          companyName: v.companyName,
          phone: v.phone,
          email: v.email,
          address: v.address,
          contactPerson: v.contactPerson,
          notes: v.notes,
          outstandingBalanceMinor: v.outstandingBalanceMinor,
          totalPurchaseMinor: stats.totalPurchaseMinor,
          receiptsCount: stats.receiptsCount,
          status: v.status,
          createdAt: v.createdAt.toISOString(),
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("vendors", "canCreate");
    const body = await request.json();
    const parsed = vendorInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid vendor details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const vendor = await Vendor.create({
      organizationId: new Types.ObjectId(ctx.organizationId),
      ...parsed.data,
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "VENDOR_CREATED",
      entityType: "Vendor",
      entityId: vendor._id.toString(),
      summary: `${ctx.user.name} added vendor "${vendor.name}".`,
    });

    return NextResponse.json({ id: vendor._id.toString() }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
