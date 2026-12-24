import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireSuperAdmin } from "@/lib/tenant";
import { updateOrganizationSchema } from "@/lib/validators";
import { Organization } from "@/models";
import { getOrganizationDetail } from "@/services/organization.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireSuperAdmin();
    const { id } = await context.params;
    await connectDB();
    const detail = await getOrganizationDetail(id);
    return NextResponse.json(detail);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireSuperAdmin();
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid organization ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = updateOrganizationSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid organization fields.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const updated = await Organization.findByIdAndUpdate(
      id,
      { $set: parsed.data },
      { new: true }
    ).lean();

    if (!updated) {
      throw new HttpError(404, "Organization not found.", "NOT_FOUND");
    }

    await writeAuditLog({
      organizationId: updated._id.toString(),
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "ORGANIZATION_UPDATED",
      entityType: "Organization",
      entityId: updated._id.toString(),
      summary: `Updated organization "${updated.name}"${parsed.data.status ? ` (status: ${parsed.data.status})` : ""}.`,
    });

    return NextResponse.json({
      id: updated._id.toString(),
      name: updated.name,
      status: updated.status,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
