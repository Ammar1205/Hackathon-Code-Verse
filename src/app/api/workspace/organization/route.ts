import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireOrgAdmin,
  requireTenantContext,
} from "@/lib/tenant";
import { updateOrganizationSchema } from "@/lib/validators";
import { Organization } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function GET() {
  try {
    const ctx = await requireTenantContext();
    return NextResponse.json({
      organization: ctx.organization,
      branding: ctx.branding,
      orgEnabledModules: ctx.orgEnabledModules,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireOrgAdmin();
    const body = await request.json();
    const parsed = updateOrganizationSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid organization details.",
        "VALIDATION_ERROR"
      );
    }

    // Organization admins cannot self-deactivate their own organization via profile edit
    const { status: _ignoredStatus, ...safeFields } = parsed.data;
    void _ignoredStatus;

    await connectDB();
    const updated = await Organization.findByIdAndUpdate(
      ctx.organizationId,
      { $set: safeFields },
      { new: true }
    ).lean();

    if (!updated) {
      throw new HttpError(404, "Organization not found.", "NOT_FOUND");
    }

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "ORGANIZATION_PROFILE_UPDATED",
      entityType: "Organization",
      entityId: ctx.organizationId,
      summary: `${ctx.user.name} updated business profile for "${updated.name}".`,
    });

    return NextResponse.json({
      organization: {
        id: updated._id.toString(),
        name: updated.name,
        slug: updated.slug,
        businessType: updated.businessType,
        ownerName: updated.ownerName,
        email: updated.email,
        phone: updated.phone,
        address: updated.address,
        currency: updated.currency,
        timezone: updated.timezone,
        status: updated.status,
        allowedOrderTypes: updated.allowedOrderTypes,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
