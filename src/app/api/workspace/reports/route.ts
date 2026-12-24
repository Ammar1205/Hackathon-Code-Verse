import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireModuleAccess,
  resolveAuthorizedBranchFilter,
} from "@/lib/tenant";
import {
  getCustomerReportData,
  getExpenseReportData,
  getFinanceReportBundle,
  getHrReportData,
  getInventoryReportData,
  getSalesReportData,
  resolveReportDateRange,
  type ReportDatePreset,
  type ReportGranularity,
} from "@/services/reports.service";
import type { ModuleId } from "@/types";

export async function GET(request: Request) {
  try {
    const ctx = await requireModuleAccess("reports", "canView");
    await connectDB();

    const { searchParams } = new URL(request.url);
    const domain = (searchParams.get("domain") || "sales").toLowerCase();
    const preset = (searchParams.get("preset") || "LAST_30_DAYS") as ReportDatePreset;
    const granularity = (searchParams.get("granularity") || "DAILY") as ReportGranularity;
    const paymentMethod = searchParams.get("paymentMethod");

    const branchIdsFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );

    const hasAny = (...mods: ModuleId[]) =>
      mods.some((m) => ctx.effectiveModules.includes(m));
    const isAdmin = ctx.user.role === "ADMIN" || ctx.user.role === "SUPER_ADMIN";

    const availableDomains: string[] = [];
    if (hasAny("pos_terminal", "order_desk", "shift_management")) {
      availableDomains.push("sales");
    }
    if (hasAny("products", "stock_movements", "vendors")) {
      availableDomains.push("inventory");
    }
    if (hasAny("customers", "customer_credit", "installments")) {
      availableDomains.push("customers");
    }
    if (isAdmin && hasAny("employees", "attendance", "salary_payments")) {
      availableDomains.push("employees");
    }
    if (
      isAdmin &&
      hasAny("my_expenses", "expense_approvals", "expense_payments")
    ) {
      availableDomains.push("expenses");
    }
    if (isAdmin && hasAny("transactions", "chart_of_accounts")) {
      availableDomains.push("financial");
    }

    if (!availableDomains.includes(domain)) {
      throw new HttpError(
        403,
        `Report domain "${domain}" is not enabled or permitted for your account.`,
        "REPORT_DOMAIN_FORBIDDEN"
      );
    }

    const range = resolveReportDateRange(
      preset,
      searchParams.get("startDate"),
      searchParams.get("endDate")
    );
    const tz = ctx.organization.timezone || "Asia/Karachi";

    let data: unknown = null;
    if (domain === "sales") {
      data = await getSalesReportData({
        organizationId: ctx.organizationId,
        branchIdsFilter,
        start: range.start,
        end: range.end,
        prevStart: range.prevStart,
        prevEnd: range.prevEnd,
        granularity,
        timezone: tz,
        paymentMethod,
      });
    } else if (domain === "inventory") {
      data = await getInventoryReportData({
        organizationId: ctx.organizationId,
        branchIdsFilter,
        start: range.start,
        end: range.end,
      });
    } else if (domain === "customers") {
      data = await getCustomerReportData({
        organizationId: ctx.organizationId,
        branchIdsFilter,
        start: range.start,
        end: range.end,
      });
    } else if (domain === "employees") {
      data = await getHrReportData({
        organizationId: ctx.organizationId,
        branchIdsFilter,
        start: range.start,
        end: range.end,
        timezone: tz,
      });
    } else if (domain === "expenses") {
      data = await getExpenseReportData({
        organizationId: ctx.organizationId,
        branchIdsFilter,
        start: range.start,
        end: range.end,
        timezone: tz,
      });
    } else if (domain === "financial") {
      data = await getFinanceReportBundle({
        organizationId: ctx.organizationId,
        branchIdsFilter,
        start: range.start,
        end: range.end,
      });
    }

    return NextResponse.json({
      domain,
      availableDomains,
      range: {
        preset,
        label: range.label,
        startDate: range.start.toISOString(),
        endDate: range.end.toISOString(),
      },
      data,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
