"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Banknote,
  Calendar,
  ClipboardList,
  Clock,
  FileEdit,
  GitBranch,
  MonitorSmartphone,
  Package,
  PackagePlus,
  RefreshCw,
  UtensilsCrossed,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState, PageSkeleton, StatCard } from "@/components/ui/states";
import { FirstUseSetupChecklist } from "@/components/dashboard/setup-checklist";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney } from "@/lib/money";
import { formatRelativeTime } from "@/lib/utils";
import {
  ORDER_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  type ModuleId,
  type OrderType,
  type PaymentMethod,
} from "@/types";

interface LiveOverviewResponse {
  organizationMetrics: {
    branchesCount: number;
    activeBranchesCount: number;
    departmentsCount: number;
    teamMembersCount: number;
    activeTeamCount: number;
    productsCount?: number;
    totalOrdersCount?: number;
  };
  operations: {
    todaySalesMinor: number;
    todayOrdersCount: number;
    averageOrderValueMinor: number;
    activeShift: {
      id: string;
      shiftNumber: string;
      branchName: string;
      openedByName: string;
      openedAt: string;
      runningSalesMinor: number;
      runningOrdersCount: number;
    } | null;
    activeShiftsCount: number;
    pendingInventoryRequestsCount: number;
    activeDraftsCount: number;
    pendingQrRequestsCount: number;
    occupiedTables: number;
    totalTables: number;
    lowStockCount: number;
    lowStockAlerts: Array<{
      id: string;
      productName: string;
      variationName: string | null;
      branchName: string;
      quantity: number;
      minStockLevel: number;
    }>;
    recentOrders: Array<{
      id: string;
      orderNumber: string;
      orderType: OrderType;
      tableNumber: string | null;
      paymentMethod: PaymentMethod;
      itemCount: number;
      totalMinor: number;
      cashierName: string;
      createdAt: string;
    }>;
    topProducts: Array<{
      productId: string;
      name: string;
      quantitySold: number;
      revenueMinor: number;
      revenue: number;
    }>;
    charts: {
      salesTrend: Array<{
        date: string;
        label: string;
        sales: number;
        orders: number;
      }>;
      salesByCategory: Array<{
        name: string;
        sales: number;
        quantity: number;
      }>;
      paymentDistribution: Array<{
        method: PaymentMethod;
        label: string;
        sales: number;
        count: number;
      }>;
    };
  };
  stage3?: {
    customers: {
      totalCustomers: number;
      outstandingCreditMinor: number;
      activeInstallmentPlans: number;
      upcomingInstallmentCount: number;
      creditComparison: { issued: number; recovered: number };
      installmentCollectionsTrend: Array<{
        date: string;
        label: string;
        amount: number;
      }>;
    };
    hr: {
      totalEmployees: number;
      presentToday: number;
      pendingAttendanceRequests: number;
      unpaidSalariesCount: number;
      unpaidSalariesMinor: number;
      attendanceDistribution: Array<{ status: string; count: number }>;
    };
    expenses: {
      monthlyExpensesMinor: number;
      pendingApprovalsCount: number;
      recentPayments: Array<{
        id: string;
        receiptNumber: string;
        expenseTitle: string;
        amountMinor: number;
        paidAt: string;
      }>;
      categoryDistribution: Array<{ name: string; amount: number }>;
      monthlyTrend: Array<{ month: string; amount: number }>;
    };
  };
  finance?: {
    totalLiquidCashMinor: number;
    periodRevenueMinor: number;
    periodExpensesMinor: number;
    netProfitMinor: number;
    accountsReceivableMinor: number;
    accountsPayableMinor: number;
    unpostedEventsCount: number;
  } | null;
  recentActivity: Array<{
    id: string;
    actorName: string;
    summary: string;
    createdAt: string;
  }>;
}

const PIE_COLORS = ["#159A80", "#0EA5E9", "#F59E0B", "#8B5CF6"];

export default function WorkspaceOverviewPage() {
  const {
    user,
    organization,
    branding,
    effectiveModules,
    selectedBranch,
    selectedBranchId,
  } = useWorkspace();

  const [data, setData] = useState<LiveOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const qs =
          selectedBranchId && selectedBranchId !== "ALL"
            ? `?branchId=${encodeURIComponent(selectedBranchId)}`
            : "";
        const res = await fetch(`/api/workspace/overview${qs}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Failed to load overview");
        setData(json);
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : "Could not load overview");
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedBranchId]
  );

  useEffect(() => {
    loadOverview(false);
    // Lightweight 30s polling for live operational summaries
    const interval = setInterval(() => loadOverview(true), 30000);
    return () => clearInterval(interval);
  }, [loadOverview]);

  const hasAny = (...ids: ModuleId[]) =>
    ids.some((id) => effectiveModules.includes(id));

  const salesEnabled = hasAny("pos_terminal", "order_desk", "shift_management");
  const inventoryEnabled = hasAny("products", "stock_movements", "inventory_requests");
  const draftsEnabled = hasAny("order_drafts", "pos_terminal");
  const tablesEnabled = hasAny("tables");
  const customersEnabled = hasAny("customers", "customer_credit", "installments");
  const hrEnabled = hasAny("employees", "attendance", "salary_payments");
  const expensesEnabled = hasAny("my_expenses", "expense_approvals", "expense_payments");
  const financeEnabled = hasAny("transactions", "chart_of_accounts");
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const todayFormatted = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  if (loading) return <PageSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        message={error || "Overview unavailable"}
        onRetry={() => loadOverview(false)}
      />
    );
  }

  const ops = data.operations;

  return (
    <div className="space-y-6">
      {/* Live Welcome & Quick Operational Header */}
      <div className="oz-animate-in oz-hero-beam relative overflow-hidden rounded-2xl border border-[var(--brand-border)] bg-[linear-gradient(135deg,var(--brand-soft)_0%,var(--bg-surface)_70%)] p-6 transition-all duration-300 hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-hover)]">
        <div
          aria-hidden="true"
          className="oz-bg-grid pointer-events-none absolute inset-0 opacity-60"
        />
        <div
          aria-hidden="true"
          className="oz-blob pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-[var(--brand-primary)]/14 blur-3xl"
        />
        <div className="relative z-[1] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="brand">{organization.name}</Badge>
              <Badge variant="outline">
                <GitBranch className="h-3 w-3" />
                {selectedBranch
                  ? `${selectedBranch.name} (${selectedBranch.code})`
                  : "All Branches"}
              </Badge>
              {salesEnabled && (
                <Badge variant={ops.activeShift ? "success" : "warning"}>
                  <Clock className="h-3 w-3" />
                  {ops.activeShift
                    ? `Shift Open: ${ops.activeShift.shiftNumber}`
                    : "No Active Shift"}
                </Badge>
              )}
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
              Welcome back, {user.name.split(" ")[0]}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--brand-text)]" />
              {todayFormatted} • Live Operations Summary
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={refreshing}
              onClick={() => loadOverview(true)}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
            {hasAny("pos_terminal") && (
              <Link href="/workspace/pos">
                <Button size="sm">
                  <MonitorSmartphone className="h-3.5 w-3.5" />
                  Open POS Terminal
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* First-Use Setup Checklist for newly created organizations (auto-hides once complete) */}
      {isAdmin && (
        <FirstUseSetupChecklist
          organizationName={organization.name}
          effectiveModules={effectiveModules}
          hasBranding={Boolean(branding.useCustomTheme || branding.logoUrl)}
          branchesCount={data.organizationMetrics.branchesCount}
          teamMembersCount={data.organizationMetrics.teamMembersCount}
          productsCount={data.organizationMetrics.productsCount ?? 0}
          activeShiftsCount={ops.activeShiftsCount}
          totalOrdersCount={data.organizationMetrics.totalOrdersCount ?? 0}
        />
      )}

      {/* Live Operational KPI Strip (Gated by Enabled Modules) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {salesEnabled && (
          <>
            <StatCard
              label="Today's Sales"
              value={formatMoney(ops.todaySalesMinor, organization.currency)}
              sublabel={`Avg order: ${formatMoney(
                ops.averageOrderValueMinor,
                organization.currency
              )}`}
              icon={<Banknote className="h-5 w-5" />}
              accent
            />
            <StatCard
              label="Today's Orders"
              value={ops.todayOrdersCount}
              sublabel={
                ops.activeShift
                  ? `Active shift: ${ops.activeShift.runningOrdersCount} orders`
                  : "Open a shift to start billing"
              }
              icon={<ClipboardList className="h-5 w-5" />}
            />
          </>
        )}

        {inventoryEnabled && (
          <StatCard
            label="Low Stock & Requests"
            value={`${ops.lowStockCount} / ${ops.pendingInventoryRequestsCount}`}
            sublabel="Low stock alerts / Pending requests"
            icon={<AlertTriangle className="h-5 w-5" />}
          />
        )}

        {(draftsEnabled || tablesEnabled) && (
          <StatCard
            label={tablesEnabled ? "Drafts & Tables" : "Active Drafts"}
            value={
              tablesEnabled
                ? `${ops.activeDraftsCount} • ${ops.occupiedTables}/${ops.totalTables}`
                : ops.activeDraftsCount
            }
            sublabel={
              ops.pendingQrRequestsCount > 0
                ? `${ops.pendingQrRequestsCount} pending QR review(s)`
                : tablesEnabled
                ? "Active drafts • Occupied tables"
                : "Held POS drafts"
            }
            icon={
              tablesEnabled ? (
                <UtensilsCrossed className="h-5 w-5" />
              ) : (
                <FileEdit className="h-5 w-5" />
              )
            }
          />
        )}
      </div>

      {/* Charts Row (Sales Trend + Sales by Category + Payment Method Distribution) */}
      {salesEnabled && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-7">
            <CardHeader>
              <div>
                <CardTitle>7-Day Sales Trend ({organization.currency})</CardTitle>
                <CardDescription>
                  Live daily revenue aggregated from finalized POS orders
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={ops.charts.salesTrend}
                    margin={{ top: 8, right: 12, left: -10, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border-subtle)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        border: "1px solid var(--border-default)",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="sales"
                      name={`Sales (${organization.currency})`}
                      stroke="var(--brand-primary)"
                      strokeWidth={2.5}
                      fill="var(--brand-soft)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader>
              <div>
                <CardTitle>Payment Method Split (7 Days)</CardTitle>
                <CardDescription>
                  Recorded distribution across Cash, Card, Credit, and EMI
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {ops.charts.paymentDistribution.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Banknote className="h-5 w-5" />}
                  title="No completed payments yet"
                  description="Finalize orders in POS to view payment distribution."
                />
              ) : (
                <div className="h-64 flex flex-col justify-between">
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={ops.charts.paymentDistribution}
                          dataKey="sales"
                          nameKey="label"
                          innerRadius={45}
                          outerRadius={72}
                          paddingAngle={3}
                        >
                          {ops.charts.paymentDistribution.map((_, idx) => (
                            <Cell
                              key={idx}
                              fill={PIE_COLORS[idx % PIE_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-wrap justify-center gap-3 text-xs">
                    {ops.charts.paymentDistribution.map((p, idx) => (
                      <div key={p.method} className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: PIE_COLORS[idx % PIE_COLORS.length],
                          }}
                        />
                        <span className="font-semibold">{p.label}:</span>
                        <span className="text-[var(--text-muted)]">
                          {p.count} orders
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Sales by Category & Top-Selling Products */}
      {salesEnabled && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-6">
            <CardHeader>
              <div>
                <CardTitle>Sales by Category (7 Days)</CardTitle>
                <CardDescription>
                  Revenue contribution by product category
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {ops.charts.salesByCategory.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Package className="h-5 w-5" />}
                  title="No category sales yet"
                  description="Category revenue appears automatically as sales are completed."
                />
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={ops.charts.salesByCategory}
                      margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="var(--border-subtle)"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip />
                      <Bar
                        dataKey="sales"
                        name={`Sales (${organization.currency})`}
                        fill="var(--brand-primary)"
                        radius={[8, 8, 0, 0]}
                        maxBarSize={42}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader>
              <div>
                <CardTitle>Top-Selling Products (7 Days)</CardTitle>
                <CardDescription>
                  Best performing items by revenue and unit volume
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {ops.topProducts.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Package className="h-5 w-5" />}
                  title="No product sales recorded yet"
                  description="Top sellers will rank here once orders are finalized."
                />
              ) : (
                <div className="space-y-3">
                  {ops.topProducts.map((tp, idx) => (
                    <div
                      key={tp.productId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-text)] font-bold">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-bold text-[var(--text-primary)] truncate">
                            {tp.name}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {tp.quantitySold} units sold
                          </p>
                        </div>
                      </div>
                      <span className="font-extrabold text-[var(--text-primary)] shrink-0">
                        {formatMoney(tp.revenueMinor, organization.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Stage 04: Finance Executive Strip & Revenue vs Expenses Chart (Only if Finance enabled & authorized) */}
      {isAdmin && financeEnabled && data.finance && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
            <StatCard
              label="Net Profit"
              value={formatMoney(data.finance.netProfitMinor, organization.currency)}
              sublabel="Accrual P&L balance"
              icon={<Banknote className="h-5 w-5" />}
              accent
            />
            <StatCard
              label="Cash & Bank"
              value={formatMoney(data.finance.totalLiquidCashMinor, organization.currency)}
              sublabel="Liquid asset balance"
              icon={<Banknote className="h-5 w-5" />}
            />
            <StatCard
              label="Receivables (AR)"
              value={formatMoney(data.finance.accountsReceivableMinor, organization.currency)}
              sublabel="Customer credit & EMI"
              icon={<ClipboardList className="h-5 w-5" />}
            />
            <StatCard
              label="Payables (AP)"
              value={formatMoney(data.finance.accountsPayableMinor, organization.currency)}
              sublabel="Vendors & approved bills"
              icon={<AlertTriangle className="h-5 w-5" />}
            />
          </div>

          <Card className="lg:col-span-7">
            <CardHeader>
              <div>
                <CardTitle>Revenue vs Expenses</CardTitle>
                <CardDescription>
                  Posted double-entry ledger totals
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Link href="/workspace/finance">
                  <Button variant="outline" size="sm">
                    Finance Hub
                  </Button>
                </Link>
                {hasAny("reports") && (
                  <Link href="/workspace/reports">
                    <Button size="sm">Reports</Button>
                  </Link>
                )}
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      {
                        name: "Revenue",
                        amount: Number((data.finance.periodRevenueMinor / 100).toFixed(2)),
                      },
                      {
                        name: "Expenses & COGS",
                        amount: Number((data.finance.periodExpensesMinor / 100).toFixed(2)),
                      },
                      {
                        name: "Net Profit",
                        amount: Number((data.finance.netProfitMinor / 100).toFixed(2)),
                      },
                    ]}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="amount" fill="var(--brand-primary)" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Stage 03: Module-Gated Customer, HR, and Expense Widgets & Charts */}
      {data.stage3 && (customersEnabled || hrEnabled || expensesEnabled) && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {customersEnabled && (
              <>
                <StatCard
                  label="Customers & EMI Plans"
                  value={`${data.stage3.customers.totalCustomers} • ${data.stage3.customers.activeInstallmentPlans}`}
                  sublabel={`${data.stage3.customers.upcomingInstallmentCount} upcoming EMIs (14d)`}
                  icon={<ClipboardList className="h-5 w-5" />}
                />
                <StatCard
                  label="Outstanding Credit"
                  value={formatMoney(
                    data.stage3.customers.outstandingCreditMinor,
                    organization.currency
                  )}
                  sublabel={`Recovered: ${organization.currency} ${data.stage3.customers.creditComparison.recovered.toLocaleString()}`}
                  icon={<Banknote className="h-5 w-5" />}
                />
              </>
            )}

            {hrEnabled && (
              <StatCard
                label="Staff Present Today"
                value={`${data.stage3.hr.presentToday} / ${data.stage3.hr.totalEmployees}`}
                sublabel={
                  isAdmin
                    ? `${data.stage3.hr.pendingAttendanceRequests} pending req • ${data.stage3.hr.unpaidSalariesCount} unpaid salaries`
                    : `${data.stage3.hr.pendingAttendanceRequests} pending attendance requests`
                }
                icon={<Clock className="h-5 w-5" />}
              />
            )}

            {expensesEnabled && (
              <StatCard
                label="Monthly Expenses"
                value={formatMoney(
                  data.stage3.expenses.monthlyExpensesMinor,
                  organization.currency
                )}
                sublabel={`${data.stage3.expenses.pendingApprovalsCount} pending approval(s)`}
                icon={<AlertTriangle className="h-5 w-5" />}
              />
            )}
          </div>

          {/* Stage 03 Analytics Charts (Real MongoDB Aggregations) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {customersEnabled && (
              <Card className="lg:col-span-6">
                <CardHeader>
                  <div>
                    <CardTitle>Credit Issued vs Recovered</CardTitle>
                    <CardDescription>
                      Cumulative receivable ledger & 14-day installment collections
                    </CardDescription>
                  </div>
                  <Link href="/workspace/customers/credit">
                    <Button variant="outline" size="sm">
                      Credit Ledger
                    </Button>
                  </Link>
                </CardHeader>
                <CardContent>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={[
                          {
                            name: "Credit Issued",
                            amount: data.stage3.customers.creditComparison.issued,
                          },
                          {
                            name: "Credit Recovered",
                            amount: data.stage3.customers.creditComparison.recovered,
                          },
                          {
                            name: "EMI Collected (14d)",
                            amount: data.stage3.customers.installmentCollectionsTrend.reduce(
                              (s, d) => s + d.amount,
                              0
                            ),
                          },
                        ]}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                        <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Bar dataKey="amount" fill="var(--brand-primary)" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            )}

            {expensesEnabled && (
              <Card className="lg:col-span-6">
                <CardHeader>
                  <div>
                    <CardTitle>Expense Breakdown by Category</CardTitle>
                    <CardDescription>
                      Approved & pending non-rejected operating expenses
                    </CardDescription>
                  </div>
                  <Link href="/workspace/expenses/approvals">
                    <Button variant="outline" size="sm">
                      Expenses
                    </Button>
                  </Link>
                </CardHeader>
                <CardContent>
                  {data.stage3.expenses.categoryDistribution.length === 0 ? (
                    <EmptyState
                      compact
                      icon={<Banknote className="h-5 w-5" />}
                      title="No expenses recorded yet"
                      description="Submitted expenses will chart by category here."
                    />
                  ) : (
                    <div className="h-56 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={data.stage3.expenses.categoryDistribution}
                          layout="vertical"
                          margin={{ left: 16 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                          <XAxis type="number" tick={{ fontSize: 11 }} />
                          <YAxis dataKey="name" type="category" tick={{ fontSize: 11 }} width={95} />
                          <Tooltip />
                          <Bar dataKey="amount" fill="#0EA5E9" radius={[0, 8, 8, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Bottom Operational Feeds: Recent Orders, Low Stock Alerts, Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {salesEnabled && (
          <Card className="lg:col-span-5">
            <CardHeader>
              <div>
                <CardTitle>Recent Transactions</CardTitle>
                <CardDescription>Latest finalized POS orders</CardDescription>
              </div>
              <Link href="/workspace/orders">
                <Button variant="outline" size="sm">
                  Order Desk
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {ops.recentOrders.length === 0 ? (
                <EmptyState
                  compact
                  icon={<ClipboardList className="h-5 w-5" />}
                  title="No orders yet"
                  description="Completed sales will appear here immediately."
                />
              ) : (
                <div className="space-y-2.5">
                  {ops.recentOrders.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 -mx-2.5 border-b border-[var(--border-subtle)] last:border-0 text-xs transition-all duration-200 hover:translate-x-1.5 hover:bg-[var(--brand-soft)]/50"
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-[var(--text-primary)]">
                          {o.orderNumber}
                          {o.tableNumber ? ` • Table ${o.tableNumber}` : ""}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {ORDER_TYPE_LABELS[o.orderType]} •{" "}
                          {PAYMENT_METHOD_LABELS[o.paymentMethod]} •{" "}
                          {formatRelativeTime(o.createdAt)}
                        </p>
                      </div>
                      <span className="font-extrabold text-[var(--brand-text)] shrink-0">
                        {formatMoney(o.totalMinor, organization.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {inventoryEnabled && (
          <Card className="lg:col-span-4">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  Low Stock Alerts
                </CardTitle>
                <CardDescription>Items at or below branch threshold</CardDescription>
              </div>
              <Link href="/workspace/inventory/requests">
                <Button variant="outline" size="sm">
                  <PackagePlus className="h-3.5 w-3.5" />
                  Requests
                </Button>
              </Link>
            </CardHeader>
            <CardContent>
              {ops.lowStockAlerts.length === 0 ? (
                <EmptyState
                  compact
                  icon={<Package className="h-5 w-5" />}
                  title="All stock levels healthy"
                  description="No items are currently below their minimum stock level."
                />
              ) : (
                <div className="space-y-2.5">
                  {ops.lowStockAlerts.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs transition-all duration-200 hover:-translate-y-0.5 hover:translate-x-1 hover:border-[var(--brand-primary)] hover:shadow-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[var(--text-primary)] truncate">
                          {a.productName}
                          {a.variationName ? ` (${a.variationName})` : ""}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] truncate">
                          {a.branchName} • Min: {a.minStockLevel}
                        </p>
                      </div>
                      <Badge variant={a.quantity <= 0 ? "danger" : "warning"}>
                        {a.quantity} left
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card className={salesEnabled && inventoryEnabled ? "lg:col-span-3" : "lg:col-span-5"}>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[var(--brand-text)]" />
                Recent Activity
              </CardTitle>
              <CardDescription>Audit log</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {data.recentActivity.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No recent events.</p>
            ) : (
              <div className="space-y-3">
                {data.recentActivity.slice(0, 6).map((log) => (
                  <div
                    key={log.id}
                    className="pb-2.5 border-b border-[var(--border-subtle)] last:border-0 last:pb-0 text-xs"
                  >
                    <p className="font-medium text-[var(--text-primary)] leading-snug">
                      {log.summary}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                      {log.actorName} • {formatRelativeTime(log.createdAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
