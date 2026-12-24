import React from "react";
import { redirect } from "next/navigation";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { getSessionUser, requireTenantContext } from "@/lib/tenant";
import { Branch, Organization } from "@/models";
import { WorkspaceProvider } from "@/components/providers/workspace-provider";
import { WorkspaceShell } from "@/components/layout/workspace-shell";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  let ctx;
  try {
    ctx = await requireTenantContext();
  } catch {
    if (user.role === "SUPER_ADMIN") {
      redirect("/super-admin/organizations");
    }
    redirect("/login");
  }

  await connectDB();

  const branchQuery: Record<string, unknown> = {
    organizationId: new Types.ObjectId(ctx.organizationId),
    status: "ACTIVE",
  };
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

  const initialData = {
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
  };

  return (
    <WorkspaceProvider initialData={initialData}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </WorkspaceProvider>
  );
}
