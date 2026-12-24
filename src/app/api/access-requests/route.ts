import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireSuperAdmin } from "@/lib/tenant";
import { accessRequestSchema } from "@/lib/validators";
import { BusinessAccessRequest } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = accessRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Please complete all required fields.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const doc = await BusinessAccessRequest.create({
      ...parsed.data,
      status: "PENDING",
    });

    await writeAuditLog({
      actorName: parsed.data.contactName,
      actorRole: "SYSTEM",
      action: "ACCESS_REQUEST_SUBMITTED",
      entityType: "BusinessAccessRequest",
      entityId: doc._id.toString(),
      summary: `New business access request from "${parsed.data.businessName}" (${parsed.data.email}).`,
    });

    return NextResponse.json(
      {
        id: doc._id.toString(),
        status: doc.status,
        message: "Your access request has been received by the Ozorko team.",
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function GET(request: Request) {
  try {
    await requireSuperAdmin();
    await connectDB();

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const search = searchParams.get("search")?.trim();

    const filter: Record<string, unknown> = {};
    if (status && status !== "ALL") {
      filter.status = status;
    }
    if (search) {
      filter.$or = [
        { businessName: { $regex: search, $options: "i" } },
        { contactName: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    const items = await BusinessAccessRequest.find(filter)
      .sort({ createdAt: -1 })
      .lean();

    return NextResponse.json({
      requests: items.map((r) => ({
        id: r._id.toString(),
        businessName: r.businessName,
        contactName: r.contactName,
        email: r.email,
        phone: r.phone,
        businessType: r.businessType,
        branchCount: r.branchCount,
        interestedModules: r.interestedModules,
        notes: r.notes,
        status: r.status,
        convertedOrganizationId: r.convertedOrganizationId
          ? r.convertedOrganizationId.toString()
          : null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
