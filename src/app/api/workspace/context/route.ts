import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, requireTenantContext } from "@/lib/tenant";
import { Branch, Organization } from "@/models";

export async function GET() {
  try {
    const ctx = await requireTenantContext();
    await connectDB();

    const branchQuery: Record<string, unknown> = {
      organizationId: new Types.ObjectId(ctx.organizationId),
      status: "ACTIVE",
    };

    // Team members only see branches they are assigned to (unless no specific restriction was set)
    if (ctx.user.role === "TEAM_MEMBER" && ctx.user.branchIds.length > 0) {
      branchQuery._id = {
        $in: ctx.user.branchIds
          .filter((id) => Types.ObjectId.isValid(id))
          .map((id) => new Types.ObjectId(id)),
      };
    }

    const [branches, availableOrganizations] = await Promise.all([
      Branch.find(branchQuery).sort({ isDefault: -1, name: 1 }).lean(),
      ctx.user.role === "SUPER_ADMIN"
        ? Organization.find({})
            .select("_id name slug status businessType")
            .sort({ name: 1 })
            .lean()
        : Promise.resolve([]),
    ]);

    return NextResponse.json({
      user: ctx.user,
      organization: ctx.organization,
      branding: ctx.branding,
      orgEnabledModules: ctx.orgEnabledModules,
      effectiveModules: ctx.effectiveModules,
      modulePermissions: ctx.modulePermissions,
      isSuperAdminInspecting: ctx.isSuperAdminInspecting,
      branches: branches.map((b) => ({
        id: b._id.toString(),
        name: b.name,
        code: b.code,
        isDefault: b.isDefault,
        status: b.status,
      })),
      availableOrganizations: availableOrganizations.map((o) => ({
        id: o._id.toString(),
        name: o.name,
        slug: o.slug,
        status: o.status,
        businessType: o.businessType,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
