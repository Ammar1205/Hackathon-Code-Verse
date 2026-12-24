import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  requireTenantContext,
  resolveAuthorizedBranchFilter,
} from "@/lib/tenant";
import { getWorkspaceOverviewData } from "@/services/dashboard.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireTenantContext();
    await connectDB();

    const { searchParams } = new URL(request.url);
    const requestedBranchId = searchParams.get("branchId");
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      requestedBranchId
    );

    const includeFinance =
      (ctx.user.role === "ADMIN" || ctx.user.role === "SUPER_ADMIN") &&
      (ctx.effectiveModules.includes("transactions") ||
        ctx.effectiveModules.includes("chart_of_accounts"));

    const overview = await getWorkspaceOverviewData(
      ctx.organizationId,
      branchFilter,
      { includeFinance }
    );

    return NextResponse.json({
      ...overview,
      effectiveModules: ctx.effectiveModules,
      orgEnabledModules: ctx.orgEnabledModules,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

