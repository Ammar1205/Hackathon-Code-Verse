"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Landmark,
  Package,
  Printer,
  Receipt,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form-field";
import { EmptyState, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney } from "@/lib/money";
import { downloadExcelCsv, openBrandedReportPdf } from "@/lib/export";

type DomainId =
  | "sales"
  | "inventory"
  | "customers"
  | "employees"
  | "expenses"
  | "financial";

const DOMAIN_META: Array<{
  id: DomainId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "sales", label: "Sales", icon: BarChart3 },
  { id: "inventory", label: "Inventory", icon: Package },
  { id: "customers", label: "Customers & EMI", icon: Users },
  { id: "employees", label: "HR & Payroll", icon: UserCheck },
  { id: "expenses", label: "Expenses", icon: Receipt },
  { id: "financial", label: "Financial", icon: Landmark },
];

const DATE_PRESETS = [
  { id: "TODAY", label: "Today" },
  { id: "YESTERDAY", label: "Yesterday" },
  { id: "LAST_7_DAYS", label: "Last 7 Days" },
  { id: "LAST_30_DAYS", label: "Last 30 Days" },
  { id: "THIS_MONTH", label: "This Month" },
  { id: "LAST_MONTH", label: "Last Month" },
  { id: "THIS_YEAR", label: "This Year" },
  { id: "CUSTOM", label: "Custom Range" },
];

function DeltaBadge({ delta }: { delta: number | null | undefined }) {
  if (delta === null || delta === undefined) return null;
  const positive = delta >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${
        positive ? "text-emerald-600" : "text-red-600"
      }`}
    >
      {positive ? (
        <TrendingUp className="h-3 w-3" />
      ) : (
        <TrendingDown className="h-3 w-3" />
      )}
      {positive ? "+" : ""}
      {delta}% vs prior
    </span>
  );
}

export default function ReportsAnalyticsPage() {
  const { organization, branding, selectedBranch, selectedBranchId } =
    useWorkspace();

  const [domain, setDomain] = useState<DomainId>("sales");
  const [availableDomains, setAvailableDomains] = useState<string[]>([
    "sales",
  ]);
  const [preset, setPreset] = useState("LAST_30_DAYS");
  const [granularity, setGranularity] = useState("DAILY");
  const [paymentMethod, setPaymentMethod] = useState("ALL");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  const [rangeLabel, setRangeLabel] = useState("Last 30 Days");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [reportData, setReportData] = useState<any>(null);
  const [loadedDomain, setLoadedDomain] = useState<DomainId | null>(null);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        domain,
        preset,
        granularity,
      });
      if (selectedBranchId && selectedBranchId !== "ALL") {
        qs.set("branchId", selectedBranchId);
      }
      if (preset === "CUSTOM") {
        if (customStart) qs.set("startDate", customStart);
        if (customEnd) qs.set("endDate", customEnd);
      }
      if (domain === "sales" && paymentMethod !== "ALL") {
        qs.set("paymentMethod", paymentMethod);
      }

      const res = await fetch(`/api/workspace/reports?${qs.toString()}`, {
        signal,
      });
      const json = await res.json();
      if (signal?.aborted) return;
      if (!res.ok) {
        if (res.status === 403 && domain !== "sales") {
          setReportData(null);
          setLoadedDomain(null);
          setDomain("sales");
          return;
        }
        throw new Error(json.error || "Failed to load report");
      }
      setAvailableDomains(json.availableDomains || [domain]);
      setRangeLabel(json.range?.label || preset);
      setReportData(json.data);
      setLoadedDomain(domain);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      toast.error(err instanceof Error ? err.message : "Could not load report");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [
    domain,
    preset,
    granularity,
    selectedBranchId,
    customStart,
    customEnd,
    paymentMethod,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    loadReport(controller.signal);
    return () => controller.abort();
  }, [loadReport]);

  const branchLabel = selectedBranch
    ? `${selectedBranch.name} (${selectedBranch.code})`
    : "All Branches";

  function handleExportCsv() {
    if (!reportData) return;
    const slug = `ozorko-${domain}-report-${new Date().toISOString().slice(0, 10)}.csv`;

    if (domain === "sales") {
      downloadExcelCsv(
        slug,
        ["Product", "Quantity Sold", "Revenue"],
        (reportData.byProduct || []).map(
          (r: { productName: string; quantity: number; revenueMinor: number }) => [
            r.productName,
            r.quantity,
            (r.revenueMinor / 100).toFixed(2),
          ]
        )
      );
    } else if (domain === "inventory") {
      downloadExcelCsv(
        slug,
        ["Branch", "Total Units", "Stock Valuation"],
        (reportData.branchValuation || []).map(
          (r: { branchName: string; units: number; valuationMinor: number }) => [
            r.branchName,
            r.units,
            (r.valuationMinor / 100).toFixed(2),
          ]
        )
      );
    } else if (domain === "customers") {
      downloadExcelCsv(
        slug,
        ["Customer ID", "Full Name", "Total Purchases", "Outstanding Credit"],
        (reportData.topCustomers || []).map(
          (c: {
            customerCode: string;
            fullName: string;
            totalPurchasesMinor: number;
            outstandingBalanceMinor: number;
          }) => [
            c.customerCode,
            c.fullName,
            (c.totalPurchasesMinor / 100).toFixed(2),
            (c.outstandingBalanceMinor / 100).toFixed(2),
          ]
        )
      );
    } else if (domain === "employees") {
      downloadExcelCsv(
        slug,
        ["Branch", "Total Attendance Punches", "Late Arrivals"],
        (reportData.attendanceByBranch || []).map(
          (b: { branchName: string; totalPunches: number; lateCount: number }) => [
            b.branchName,
            b.totalPunches,
            b.lateCount,
          ]
        )
      );
    } else if (domain === "expenses") {
      downloadExcelCsv(
        slug,
        ["Category", "Claims", "Total Amount"],
        (reportData.byCategory || []).map(
          (c: { categoryName: string; count: number; amountMinor: number }) => [
            c.categoryName,
            c.count,
            (c.amountMinor / 100).toFixed(2),
          ]
        )
      );
    } else if (domain === "financial") {
      downloadExcelCsv(
        slug,
        ["Code", "Account", "Category", "Debit", "Credit", "Balance"],
        (reportData.trialBalance?.rows || []).map(
          (r: {
            code: string;
            name: string;
            category: string;
            debitMinor: number;
            creditMinor: number;
            balanceMinor: number;
          }) => [
            r.code,
            r.name,
            r.category,
            (r.debitMinor / 100).toFixed(2),
            (r.creditMinor / 100).toFixed(2),
            (r.balanceMinor / 100).toFixed(2),
          ]
        )
      );
    }
    toast.success("Report exported to Excel-compatible CSV.");
  }

  function handleExportPdf() {
    if (!reportData) return;
    const titleMap: Record<DomainId, string> = {
      sales: "Sales Performance Report",
      inventory: "Inventory Valuation & Stock Report",
      customers: "Customer Receivables & Installments Report",
      employees: "HR Attendance & Payroll Report",
      expenses: "Operating Expenses Report",
      financial: "Financial Statements (P&L, Balance Sheet & Trial Balance)",
    };

    const summaryItems: Array<{ label: string; value: string }> = [];
    const tables: Array<{
      title: string;
      headers: string[];
      rows: Array<Array<string | number>>;
    }> = [];

    if (domain === "sales") {
      const s = reportData.summary;
      summaryItems.push(
        { label: "Net Sales", value: formatMoney(s.netSalesMinor, organization.currency) },
        { label: "Orders", value: String(s.ordersCount) },
        { label: "Avg Order Value", value: formatMoney(s.averageOrderValueMinor, organization.currency) },
        { label: "Discounts / Refunds", value: `${formatMoney(s.discountsMinor, organization.currency)} / ${formatMoney(s.refundedMinor, organization.currency)}` }
      );
      tables.push({
        title: "Top Selling Products",
        headers: ["Product", "Units Sold", "Revenue"],
        rows: (reportData.byProduct || []).map(
          (r: { productName: string; quantity: number; revenueMinor: number }) => [
            r.productName,
            r.quantity,
            formatMoney(r.revenueMinor, organization.currency),
          ]
        ),
      });
      tables.push({
        title: "Sales by Payment Method",
        headers: ["Method", "Orders", "Revenue"],
        rows: (reportData.byPayment || []).map(
          (p: { method: string; orders: number; salesMinor: number }) => [
            p.method,
            p.orders,
            formatMoney(p.salesMinor, organization.currency),
          ]
        ),
      });
    } else if (domain === "inventory") {
      const s = reportData.summary;
      summaryItems.push(
        { label: "Total Units", value: String(s.totalUnits) },
        { label: "Purchase Value", value: formatMoney(s.purchaseValuationMinor, organization.currency) },
        { label: "Retail Value", value: formatMoney(s.retailValuationMinor, organization.currency) },
        { label: "Low / Out of Stock", value: `${s.lowStockCount} / ${s.outOfStockCount}` }
      );
      tables.push({
        title: "Branch-wise Stock Valuation",
        headers: ["Branch", "Units", "Cost Valuation"],
        rows: (reportData.branchValuation || []).map(
          (b: { branchName: string; units: number; valuationMinor: number }) => [
            b.branchName,
            b.units,
            formatMoney(b.valuationMinor, organization.currency),
          ]
        ),
      });
    } else if (domain === "customers") {
      const s = reportData.summary;
      summaryItems.push(
        { label: "Customers", value: String(s.totalCustomers) },
        { label: "Outstanding Credit", value: formatMoney(s.totalOutstandingCreditMinor, organization.currency) },
        { label: "Credit Repaid", value: formatMoney(s.periodCreditRepaymentsMinor, organization.currency) },
        { label: "EMI Collections", value: formatMoney(s.periodEmiCollectionsMinor, organization.currency) }
      );
      tables.push({
        title: "Top Customers",
        headers: ["Code", "Name", "Total Purchases", "Outstanding Credit"],
        rows: (reportData.topCustomers || []).map(
          (c: {
            customerCode: string;
            fullName: string;
            totalPurchasesMinor: number;
            outstandingBalanceMinor: number;
          }) => [
            c.customerCode,
            c.fullName,
            formatMoney(c.totalPurchasesMinor, organization.currency),
            formatMoney(c.outstandingBalanceMinor, organization.currency),
          ]
        ),
      });
    } else if (domain === "employees") {
      const s = reportData.summary;
      summaryItems.push(
        { label: "Active Staff", value: String(s.activeEmployees) },
        { label: "Present / Late", value: `${s.presentPunches} / ${s.lateArrivals}` },
        { label: "Payroll Paid", value: formatMoney(s.payrollPaidMinor, organization.currency) },
        { label: "Payroll Unpaid", value: formatMoney(s.payrollUnpaidMinor, organization.currency) }
      );
      tables.push({
        title: "Attendance by Branch",
        headers: ["Branch", "Total Punches", "Late Arrivals"],
        rows: (reportData.attendanceByBranch || []).map(
          (b: { branchName: string; totalPunches: number; lateCount: number }) => [
            b.branchName,
            b.totalPunches,
            b.lateCount,
          ]
        ),
      });
    } else if (domain === "expenses") {
      const s = reportData.summary;
      summaryItems.push(
        { label: "Approved", value: formatMoney(s.approvedMinor, organization.currency) },
        { label: "Paid", value: formatMoney(s.paidMinor, organization.currency) },
        { label: "Unpaid Approved", value: formatMoney(s.unpaidApprovedMinor, organization.currency) },
        { label: "Pending", value: formatMoney(s.pendingMinor, organization.currency) }
      );
      tables.push({
        title: "Expenses by Category",
        headers: ["Category", "Claims", "Total"],
        rows: (reportData.byCategory || []).map(
          (c: { categoryName: string; count: number; amountMinor: number }) => [
            c.categoryName,
            c.count,
            formatMoney(c.amountMinor, organization.currency),
          ]
        ),
      });
    } else if (domain === "financial") {
      const k = reportData.kpis;
      summaryItems.push(
        { label: "Period Revenue", value: formatMoney(k.periodRevenueMinor, organization.currency) },
        { label: "Period Expenses", value: formatMoney(k.periodExpensesMinor, organization.currency) },
        { label: "Net Profit", value: formatMoney(k.periodNetProfitMinor, organization.currency) },
        { label: "Cash + Bank", value: formatMoney(k.totalLiquidCashMinor, organization.currency) }
      );
      tables.push({
        title: "Trial Balance",
        headers: ["Code", "Account", "Category", "Debit", "Credit", "Balance"],
        rows: (reportData.trialBalance?.rows || []).map(
          (r: {
            code: string;
            name: string;
            category: string;
            debitMinor: number;
            creditMinor: number;
            balanceMinor: number;
          }) => [
            r.code,
            r.name,
            r.category,
            formatMoney(r.debitMinor, organization.currency),
            formatMoney(r.creditMinor, organization.currency),
            formatMoney(r.balanceMinor, organization.currency),
          ]
        ),
      });
    }

    openBrandedReportPdf({
      organizationName: organization.name,
      logoUrl: branding.logoUrl,
      primaryColor: branding.primaryColor,
      reportTitle: titleMap[domain],
      dateRangeLabel: rangeLabel,
      branchLabel,
      summaryItems,
      tables,
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Real-time MongoDB analytics scoped to your enabled modules, selected branch, and date range."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel / CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportPdf}>
              <Download className="h-3.5 w-3.5" />
              PDF Report
            </Button>
            <Button size="sm" onClick={handleExportPdf}>
              <Printer className="h-3.5 w-3.5" />
              Print
            </Button>
          </div>
        }
      />

      {/* Domain Tabs & Filters */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {DOMAIN_META.filter((d) => availableDomains.includes(d.id)).map((d) => {
            const Icon = d.icon;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  if (d.id !== domain) {
                    setReportData(null);
                    setLoadedDomain(null);
                    setLoading(true);
                    setDomain(d.id);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  domain === d.id
                    ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                    : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {d.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
          <Select
            aria-label="Date preset"
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            className="w-40 h-9 text-xs"
          >
            {DATE_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </Select>

          {preset === "CUSTOM" && (
            <>
              <Input
                type="date"
                aria-label="Custom start date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-36 h-9 text-xs"
              />
              <Input
                type="date"
                aria-label="Custom end date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-36 h-9 text-xs"
              />
            </>
          )}

          {domain === "sales" && (
            <>
              <Select
                aria-label="Chart granularity"
                value={granularity}
                onChange={(e) => setGranularity(e.target.value)}
                className="w-32 h-9 text-xs"
              >
                <option value="HOURLY">Hourly</option>
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
              </Select>
              <Select
                aria-label="Payment method filter"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="w-36 h-9 text-xs"
              >
                <option value="ALL">All Payments</option>
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="CREDIT">Credit</option>
                <option value="EMI">EMI</option>
              </Select>
            </>
          )}

          <Badge variant="outline" className="ml-auto">
            {branchLabel} • {rangeLabel}
          </Badge>
        </div>
      </Card>

      {loading || !reportData || loadedDomain !== domain ? (
        <PageSkeleton />
      ) : (
        <>
          {/* SALES REPORT */}
          {domain === "sales" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Net Sales</p>
                  <p className="mt-1 text-xl font-extrabold text-[var(--brand-text)]">
                    {formatMoney(
                      reportData.summary.netSalesMinor,
                      organization.currency
                    )}
                  </p>
                  <DeltaBadge delta={reportData.summary.salesDeltaPercent} />
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Completed Orders</p>
                  <p className="mt-1 text-2xl font-extrabold">
                    {reportData.summary.ordersCount}
                  </p>
                  <DeltaBadge delta={reportData.summary.ordersDeltaPercent} />
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Avg Order Value</p>
                  <p className="mt-1 text-xl font-extrabold">
                    {formatMoney(
                      reportData.summary.averageOrderValueMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Discounts Given</p>
                  <p className="mt-1 text-xl font-extrabold text-amber-600">
                    {formatMoney(
                      reportData.summary.discountsMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Refunds</p>
                  <p className="mt-1 text-xl font-extrabold text-red-600">
                    {formatMoney(
                      reportData.summary.refundedMinor,
                      organization.currency
                    )}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {reportData.summary.refundedCount} order(s)
                  </p>
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <Card className="lg:col-span-8 p-5">
                  <h3 className="text-sm font-bold mb-3">
                    Sales Trend ({granularity})
                  </h3>
                  {reportData.trend.length === 0 ? (
                    <EmptyState
                      compact
                      icon={<BarChart3 className="h-5 w-5" />}
                      title="No sales in this period"
                      description="Adjust the date range or finalize POS orders."
                    />
                  ) : (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={reportData.trend}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                          <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Area
                            type="monotone"
                            dataKey="sales"
                            stroke="var(--brand-primary)"
                            fill="var(--brand-soft)"
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </Card>

                <Card className="lg:col-span-4 p-5 space-y-3">
                  <h3 className="text-sm font-bold">By Payment Method</h3>
                  {reportData.byPayment.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">No data</p>
                  ) : (
                    reportData.byPayment.map(
                      (p: { method: string; orders: number; salesMinor: number }) => (
                        <div
                          key={p.method}
                          className="flex items-center justify-between text-xs border-b border-[var(--border-subtle)] pb-2 last:border-0"
                        >
                          <div>
                            <p className="font-bold">{p.method}</p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {p.orders} orders
                            </p>
                          </div>
                          <span className="font-extrabold">
                            {formatMoney(p.salesMinor, organization.currency)}
                          </span>
                        </div>
                      )
                    )
                  )}
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="p-5">
                  <h3 className="text-sm font-bold mb-3">Best-Selling Products</h3>
                  <div className="space-y-2 text-xs">
                    {reportData.byProduct.map(
                      (p: { productName: string; quantity: number; revenueMinor: number }) => (
                        <div
                          key={p.productName}
                          className="flex justify-between border-b border-[var(--border-subtle)] pb-2 last:border-0"
                        >
                          <span className="font-semibold">
                            {p.productName}{" "}
                            <span className="text-[var(--text-muted)]">
                              ({p.quantity} units)
                            </span>
                          </span>
                          <span className="font-bold">
                            {formatMoney(p.revenueMinor, organization.currency)}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </Card>
                <Card className="p-5">
                  <h3 className="text-sm font-bold mb-3">
                    Sales by Branch & Staff
                  </h3>
                  <div className="space-y-2 text-xs">
                    {reportData.byBranch.map(
                      (b: { branchName: string; orders: number; salesMinor: number }) => (
                        <div
                          key={b.branchName}
                          className="flex justify-between border-b border-[var(--border-subtle)] pb-2"
                        >
                          <span className="font-semibold">
                            {b.branchName} ({b.orders} orders)
                          </span>
                          <span className="font-bold text-[var(--brand-text)]">
                            {formatMoney(b.salesMinor, organization.currency)}
                          </span>
                        </div>
                      )
                    )}
                    {reportData.byEmployee.slice(0, 6).map(
                      (e: { employeeName: string; orders: number; salesMinor: number }) => (
                        <div
                          key={e.employeeName}
                          className="flex justify-between text-[11px] text-[var(--text-secondary)]"
                        >
                          <span>Cashier: {e.employeeName} ({e.orders})</span>
                          <span className="font-semibold">
                            {formatMoney(e.salesMinor, organization.currency)}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </Card>
              </div>
            </div>
          )}

          {/* INVENTORY REPORT */}
          {domain === "inventory" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Current Units</p>
                  <p className="mt-1 text-2xl font-extrabold">
                    {reportData.summary.totalUnits}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Cost Valuation</p>
                  <p className="mt-1 text-lg font-extrabold text-[var(--brand-text)]">
                    {formatMoney(
                      reportData.summary.purchaseValuationMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Retail Value</p>
                  <p className="mt-1 text-lg font-extrabold">
                    {formatMoney(
                      reportData.summary.retailValuationMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Low / Out Stock</p>
                  <p className="mt-1 text-2xl font-extrabold text-amber-600">
                    {reportData.summary.lowStockCount} /{" "}
                    {reportData.summary.outOfStockCount}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Adjustments</p>
                  <p className="mt-1 text-2xl font-extrabold">
                    {reportData.summary.adjustmentsCount}
                  </p>
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="p-5">
                  <h3 className="text-sm font-bold mb-3">
                    Fast-Moving vs Slow-Moving Products
                  </h3>
                  <div className="grid grid-cols-2 gap-4 text-xs">
                    <div className="space-y-1.5">
                      <p className="font-bold text-emerald-600 uppercase text-[10px]">
                        Fast Moving
                      </p>
                      {reportData.fastMoving.map(
                        (f: { productName: string; soldQty: number }) => (
                          <div key={f.productName} className="flex justify-between">
                            <span className="truncate pr-2">{f.productName}</span>
                            <span className="font-bold">{f.soldQty}</span>
                          </div>
                        )
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <p className="font-bold text-amber-600 uppercase text-[10px]">
                        Slow Moving
                      </p>
                      {reportData.slowMoving.map(
                        (s: { productName: string; soldQty: number }) => (
                          <div key={s.productName} className="flex justify-between">
                            <span className="truncate pr-2">{s.productName}</span>
                            <span className="font-bold">{s.soldQty}</span>
                          </div>
                        )
                      )}
                    </div>
                  </div>
                </Card>

                <Card className="p-5">
                  <h3 className="text-sm font-bold mb-3">
                    Vendor Purchases & Branch Stock
                  </h3>
                  <div className="space-y-2 text-xs">
                    {reportData.branchValuation.map(
                      (b: { branchName: string; units: number; valuationMinor: number }) => (
                        <div
                          key={b.branchName}
                          className="flex justify-between border-b border-[var(--border-subtle)] pb-2"
                        >
                          <span className="font-semibold">
                            {b.branchName} ({b.units} units)
                          </span>
                          <span className="font-bold">
                            {formatMoney(b.valuationMinor, organization.currency)}
                          </span>
                        </div>
                      )
                    )}
                    {reportData.vendorPurchases.map(
                      (v: { vendorName: string; receipts: number; totalMinor: number }) => (
                        <div
                          key={v.vendorName}
                          className="flex justify-between text-[11px] text-[var(--text-secondary)]"
                        >
                          <span>Vendor: {v.vendorName} ({v.receipts} POs)</span>
                          <span className="font-semibold">
                            {formatMoney(v.totalMinor, organization.currency)}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </Card>
              </div>
            </div>
          )}

          {/* CUSTOMER REPORT */}
          {domain === "customers" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Total Customers</p>
                  <p className="mt-1 text-2xl font-extrabold">
                    {reportData.summary.totalCustomers}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Outstanding Credit</p>
                  <p className="mt-1 text-xl font-extrabold text-amber-600">
                    {formatMoney(
                      reportData.summary.totalOutstandingCreditMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Credit Repayments</p>
                  <p className="mt-1 text-xl font-extrabold text-emerald-600">
                    {formatMoney(
                      reportData.summary.periodCreditRepaymentsMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">EMI Collections</p>
                  <p className="mt-1 text-xl font-extrabold text-[var(--brand-text)]">
                    {formatMoney(
                      reportData.summary.periodEmiCollectionsMinor,
                      organization.currency
                    )}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {reportData.summary.overdueInstallmentsCount} overdue •{" "}
                    {reportData.summary.upcomingInstallmentsCount} upcoming
                  </p>
                </Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="p-5 space-y-2.5">
                  <h3 className="text-sm font-bold">Credit Aging Analysis</h3>
                  {reportData.creditAging.map(
                    (a: { bucket: string; amountMinor: number }) => (
                      <div
                        key={a.bucket}
                        className="flex justify-between text-xs border-b border-[var(--border-subtle)] pb-2 last:border-0"
                      >
                        <span className="font-semibold">{a.bucket}</span>
                        <span className="font-bold">
                          {formatMoney(a.amountMinor, organization.currency)}
                        </span>
                      </div>
                    )
                  )}
                </Card>
                <Card className="p-5 space-y-2.5">
                  <h3 className="text-sm font-bold">Top Customers</h3>
                  {reportData.topCustomers.map(
                    (c: {
                      id: string;
                      fullName: string;
                      totalPurchasesMinor: number;
                      outstandingBalanceMinor: number;
                    }) => (
                      <div
                        key={c.id}
                        className="flex justify-between text-xs border-b border-[var(--border-subtle)] pb-2 last:border-0"
                      >
                        <span className="font-semibold">{c.fullName}</span>
                        <span className="font-bold">
                          {formatMoney(c.totalPurchasesMinor, organization.currency)}
                        </span>
                      </div>
                    )
                  )}
                </Card>
              </div>
            </div>
          )}

          {/* HR REPORT */}
          {domain === "employees" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Active Employees</p>
                  <p className="mt-1 text-2xl font-extrabold">
                    {reportData.summary.activeEmployees}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Present / Late</p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-600">
                    {reportData.summary.presentPunches} /{" "}
                    <span className="text-amber-600">
                      {reportData.summary.lateArrivals}
                    </span>
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Payroll Disbursed</p>
                  <p className="mt-1 text-xl font-extrabold text-emerald-600">
                    {formatMoney(
                      reportData.summary.payrollPaidMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Payroll Unpaid</p>
                  <p className="mt-1 text-xl font-extrabold text-amber-600">
                    {formatMoney(
                      reportData.summary.payrollUnpaidMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
              </div>

              <Card className="p-5 space-y-2.5">
                <h3 className="text-sm font-bold">Attendance by Branch</h3>
                {reportData.attendanceByBranch.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    No attendance logs in this range.
                  </p>
                ) : (
                  reportData.attendanceByBranch.map(
                    (b: {
                      branchName: string;
                      totalPunches: number;
                      lateCount: number;
                    }) => (
                      <div
                        key={b.branchName}
                        className="flex justify-between text-xs border-b border-[var(--border-subtle)] pb-2 last:border-0"
                      >
                        <span className="font-semibold">{b.branchName}</span>
                        <span>
                          <strong>{b.totalPunches}</strong> punches •{" "}
                          <span className="text-amber-600">{b.lateCount} late</span>
                        </span>
                      </div>
                    )
                  )
                )}
              </Card>
            </div>
          )}

          {/* EXPENSE REPORT */}
          {domain === "expenses" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Approved</p>
                  <p className="mt-1 text-xl font-extrabold">
                    {formatMoney(
                      reportData.summary.approvedMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Paid</p>
                  <p className="mt-1 text-xl font-extrabold text-emerald-600">
                    {formatMoney(
                      reportData.summary.paidMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Unpaid Approved</p>
                  <p className="mt-1 text-xl font-extrabold text-amber-600">
                    {formatMoney(
                      reportData.summary.unpaidApprovedMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Pending Approval</p>
                  <p className="mt-1 text-xl font-extrabold">
                    {formatMoney(
                      reportData.summary.pendingMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
              </div>

              <Card className="p-5">
                <h3 className="text-sm font-bold mb-3">Expenses by Category</h3>
                {reportData.byCategory.length === 0 ? (
                  <EmptyState
                    compact
                    icon={<Receipt className="h-5 w-5" />}
                    title="No expenses in this period"
                    description="Adjust the date range or submit expenses."
                  />
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={reportData.byCategory}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                        <XAxis dataKey="categoryName" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar
                          dataKey="amount"
                          fill="var(--brand-primary)"
                          radius={[8, 8, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* FINANCIAL REPORT */}
          {domain === "financial" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Period Revenue</p>
                  <p className="mt-1 text-lg font-extrabold text-emerald-600">
                    {formatMoney(
                      reportData.kpis.periodRevenueMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Period Expenses</p>
                  <p className="mt-1 text-lg font-extrabold">
                    {formatMoney(
                      reportData.kpis.periodExpensesMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Net Profit</p>
                  <p className="mt-1 text-lg font-extrabold text-[var(--brand-text)]">
                    {formatMoney(
                      reportData.kpis.periodNetProfitMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Total Assets</p>
                  <p className="mt-1 text-lg font-extrabold">
                    {formatMoney(
                      reportData.balanceSheet.totalAssetsMinor,
                      organization.currency
                    )}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs text-[var(--text-muted)]">Trial Balance</p>
                  <p className="mt-1 text-sm font-extrabold">
                    {reportData.trialBalance.isBalanced
                      ? "Balanced ✓"
                      : "Unbalanced"}
                  </p>
                </Card>
              </div>

              <Card className="overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex justify-between items-center">
                  <h3 className="text-sm font-bold">Trial Balance Summary</h3>
                  <Badge
                    variant={
                      reportData.balanceSheet.isBalanced ? "success" : "danger"
                    }
                  >
                    Assets = Liabilities + Equity
                  </Badge>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[var(--bg-subtle)] text-left uppercase text-[var(--text-muted)]">
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Account</th>
                        <th className="px-4 py-2.5 text-right">Debit</th>
                        <th className="px-4 py-2.5 text-right">Credit</th>
                        <th className="px-4 py-2.5 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {reportData.trialBalance.rows
                        .filter(
                          (r: { debitMinor: number; creditMinor: number }) =>
                            r.debitMinor > 0 || r.creditMinor > 0
                        )
                        .map(
                          (r: {
                            accountId: string;
                            code: string;
                            name: string;
                            debitMinor: number;
                            creditMinor: number;
                            balanceMinor: number;
                          }) => (
                            <tr key={r.accountId}>
                              <td className="px-4 py-2 font-mono font-bold">
                                {r.code}
                              </td>
                              <td className="px-4 py-2 font-semibold">{r.name}</td>
                              <td className="px-4 py-2 text-right">
                                {formatMoney(r.debitMinor, organization.currency)}
                              </td>
                              <td className="px-4 py-2 text-right">
                                {formatMoney(r.creditMinor, organization.currency)}
                              </td>
                              <td className="px-4 py-2 text-right font-bold">
                                {formatMoney(r.balanceMinor, organization.currency)}
                              </td>
                            </tr>
                          )
                        )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
