import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  requireAnyModuleAccess,
  resolveAuthorizedBranchFilter,
} from "@/lib/tenant";
import { getFinancialStatementsData } from "@/services/finance.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["transactions", "chart_of_accounts", "reports"],
      "canView"
    );
    await connectDB();

    const { searchParams } = new URL(request.url);
    const branchIdsFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );
    const startDateStr = searchParams.get("startDate");
    const endDateStr = searchParams.get("endDate");

    const startDate = startDateStr ? new Date(startDateStr) : undefined;
    let endDate: Date | undefined = undefined;
    if (endDateStr) {
      endDate = new Date(endDateStr);
      endDate.setHours(23, 59, 59, 999);
    }

    const statements = await getFinancialStatementsData(ctx.organizationId, {
      branchIdsFilter,
      startDate,
      endDate,
    });

    return NextResponse.json(statements);
  } catch (err) {
    return handleApiError(err);
  }
}
