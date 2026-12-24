import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireOrgAdmin } from "@/lib/tenant";
import { reconcileUnpostedFinancialEvents } from "@/services/finance.service";

export async function POST(request: Request) {
  try {
    const ctx = await requireOrgAdmin();
    const hasFinance =
      ctx.effectiveModules.includes("transactions") ||
      ctx.effectiveModules.includes("chart_of_accounts");
    if (!hasFinance) {
      throw new HttpError(403, "Finance module is not enabled.", "MODULE_FORBIDDEN");
    }

    await connectDB();
    let fromDate: Date | undefined;
    let toDate: Date | undefined;
    try {
      const body = await request.json();
      if (body?.fromDate) fromDate = new Date(body.fromDate);
      if (body?.toDate) {
        toDate = new Date(body.toDate);
        toDate.setHours(23, 59, 59, 999);
      }
    } catch {
      // Empty body reconciles all unposted events
    }

    const result = await reconcileUnpostedFinancialEvents(ctx, {
      fromDate,
      toDate,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
