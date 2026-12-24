"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  BookOpen,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Landmark,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { FormField, Input, Select, Textarea } from "@/components/ui/form-field";
import { EmptyState, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney, toMinor } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { downloadExcelCsv, openPrintableHtmlDocument } from "@/lib/export";
import type { AccountCategory } from "@/types";

interface AccountOption {
  id: string;
  code: string;
  name: string;
  category: AccountCategory;
  normalBalance: "DEBIT" | "CREDIT";
  balanceMinor: number;
  status: string;
}

interface JournalLineRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountCategory: AccountCategory;
  debitMinor: number;
  creditMinor: number;
  memo: string;
}

interface JournalEntryRow {
  id: string;
  referenceNumber: string;
  branchName: string;
  transactionDate: string;
  postingDate: string;
  description: string;
  sourceModule: string;
  sourceRecordId: string | null;
  eventType: string;
  paymentMethod: string | null;
  status: "POSTED" | "REVERSED";
  totalDebitMinor: number;
  totalCreditMinor: number;
  createdByName: string;
  lines: JournalLineRow[];
}

interface AccountBalanceRow {
  accountId: string;
  code: string;
  name: string;
  category: AccountCategory;
  debitMinor: number;
  creditMinor: number;
  balanceMinor: number;
}

interface StatementsResponse {
  unpostedEventsCount: number;
  kpis: {
    cashBalanceMinor: number;
    bankBalanceMinor: number;
    totalLiquidCashMinor: number;
    accountsReceivableMinor: number;
    inventoryAssetMinor: number;
    accountsPayableMinor: number;
    salariesPayableMinor: number;
    periodRevenueMinor: number;
    periodExpensesMinor: number;
    periodNetProfitMinor: number;
    grossProfitMinor: number;
  };
  trialBalance: {
    rows: AccountBalanceRow[];
    totalDebitMinor: number;
    totalCreditMinor: number;
    isBalanced: boolean;
  };
  profitAndLoss: {
    revenueAccounts: AccountBalanceRow[];
    expenseAccounts: AccountBalanceRow[];
    totalRevenueMinor: number;
    cogsMinor: number;
    grossProfitMinor: number;
    operatingExpensesMinor: number;
    totalExpensesMinor: number;
    netProfitMinor: number;
  };
  balanceSheet: {
    assetAccounts: AccountBalanceRow[];
    liabilityAccounts: AccountBalanceRow[];
    equityAccounts: AccountBalanceRow[];
    totalAssetsMinor: number;
    totalLiabilitiesMinor: number;
    baseEquityMinor: number;
    currentNetProfitMinor: number;
    totalEquityMinor: number;
    totalLiabilitiesAndEquityMinor: number;
    isBalanced: boolean;
  };
  cashFlow: {
    activities: Array<{
      eventType: string;
      label: string;
      inflowMinor: number;
      outflowMinor: number;
      netMinor: number;
    }>;
    totalInflowMinor: number;
    totalOutflowMinor: number;
    netCashFlowMinor: number;
    endingCashMinor: number;
    endingBankMinor: number;
  };
}

function makeKey(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function sourceRouteForModule(mod: string): string | null {
  const map: Record<string, string> = {
    pos_terminal: "/workspace/orders",
    order_desk: "/workspace/orders",
    customers: "/workspace/customers",
    customer_credit: "/workspace/customers/credit",
    installments: "/workspace/customers/installments",
    vendors: "/workspace/inventory/vendors",
    salary_payments: "/workspace/hr/payroll",
    expense_approvals: "/workspace/expenses/approvals",
    expense_payments: "/workspace/expenses/payments",
  };
  return map[mod] ?? null;
}

export default function FinanceHubPage() {
  const { organization, user, selectedBranchId } = useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [tab, setTab] = useState<
    "transactions" | "ledger" | "pnl" | "balance_sheet" | "trial_balance"
  >("transactions");
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [statements, setStatements] = useState<StatementsResponse | null>(null);
  const [entries, setEntries] = useState<JournalEntryRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Filters
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sourceModule, setSourceModule] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [ledgerAccountId, setLedgerAccountId] = useState("ALL");
  const [sortBy, setSortBy] = useState("date_desc");

  // Modals
  const [detailEntry, setDetailEntry] = useState<JournalEntryRow | null>(null);
  const [reverseTarget, setReverseTarget] = useState<JournalEntryRow | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const [openingOpen, setOpeningOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reconciling, setReconciling] = useState(false);

  // Manual Journal Form
  const [manualDesc, setManualDesc] = useState("");
  const [manualDate, setManualDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [manualKey, setManualKey] = useState(() => makeKey("mjrn"));
  const [manualLines, setManualLines] = useState<
    Array<{ accountId: string; debit: string; credit: string; memo: string }>
  >([
    { accountId: "", debit: "", credit: "", memo: "" },
    { accountId: "", debit: "", credit: "", memo: "" },
  ]);

  // Opening Balances Form
  const [openingDate, setOpeningDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [openingNotes, setOpeningNotes] = useState("Initial opening balances");
  const [openingKey, setOpeningKey] = useState(() => makeKey("opb"));
  const [openingRows, setOpeningRows] = useState<
    Array<{ accountId: string; amount: string; side: "DEBIT" | "CREDIT" }>
  >([{ accountId: "", amount: "", side: "DEBIT" }]);

  const loadFinance = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "25",
        sortBy,
      });
      const stmtQs = new URLSearchParams();
      if (selectedBranchId && selectedBranchId !== "ALL") {
        qs.set("branchId", selectedBranchId);
        stmtQs.set("branchId", selectedBranchId);
      }
      if (startDate) {
        qs.set("startDate", startDate);
        stmtQs.set("startDate", startDate);
      }
      if (endDate) {
        qs.set("endDate", endDate);
        stmtQs.set("endDate", endDate);
      }
      if (search.trim()) qs.set("search", search.trim());
      if (sourceModule !== "ALL") qs.set("sourceModule", sourceModule);
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      if (tab === "ledger" && ledgerAccountId !== "ALL") {
        qs.set("accountId", ledgerAccountId);
      }

      const [acctRes, stmtRes, jrnRes] = await Promise.all([
        fetch("/api/workspace/finance/accounts"),
        fetch(`/api/workspace/finance/statements?${stmtQs.toString()}`),
        fetch(`/api/workspace/finance/journals?${qs.toString()}`),
      ]);

      if (acctRes.ok) {
        const a = await acctRes.json();
        setAccounts(a.accounts || []);
      }
      if (stmtRes.ok) {
        setStatements(await stmtRes.json());
      }
      if (jrnRes.ok) {
        const j = await jrnRes.json();
        setEntries(j.entries || []);
        setTotalPages(j.pagination?.totalPages || 1);
      }
    } catch {
      toast.error("Failed to load financial ledger.");
    } finally {
      setLoading(false);
    }
  }, [
    page,
    sortBy,
    selectedBranchId,
    startDate,
    endDate,
    search,
    sourceModule,
    statusFilter,
    tab,
    ledgerAccountId,
  ]);

  useEffect(() => {
    loadFinance();
  }, [loadFinance]);

  const manualTotals = useMemo(() => {
    const debit = manualLines.reduce(
      (s, l) => s + toMinor(Number(l.debit) || 0),
      0
    );
    const credit = manualLines.reduce(
      (s, l) => s + toMinor(Number(l.credit) || 0),
      0
    );
    return { debit, credit, balanced: debit > 0 && debit === credit };
  }, [manualLines]);

  async function handleReconcile() {
    setReconciling(true);
    try {
      const res = await fetch("/api/workspace/finance/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Reconciliation failed");
      toast.success(
        `Reconciled ${json.postedCount} historical event(s) into balanced journal entries.`
      );
      loadFinance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reconciliation failed");
    } finally {
      setReconciling(false);
    }
  }

  async function submitManualJournal(e: React.FormEvent) {
    e.preventDefault();
    if (!manualTotals.balanced) {
      toast.error("Debits and credits must be equal and greater than zero.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/workspace/finance/journals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: selectedBranchId !== "ALL" ? selectedBranchId : null,
          transactionDate: manualDate,
          description: manualDesc.trim(),
          idempotencyKey: manualKey,
          lines: manualLines.map((l) => ({
            accountId: l.accountId,
            debit: Number(l.debit) || 0,
            credit: Number(l.credit) || 0,
            memo: l.memo.trim(),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not post journal");
      toast.success(`Journal ${json.entry.referenceNumber} posted.`);
      setManualOpen(false);
      setManualDesc("");
      setManualKey(makeKey("mjrn"));
      setManualLines([
        { accountId: "", debit: "", credit: "", memo: "" },
        { accountId: "", debit: "", credit: "", memo: "" },
      ]);
      loadFinance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Posting failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitOpeningBalances(e: React.FormEvent) {
    e.preventDefault();
    const valid = openingRows.filter(
      (r) => r.accountId && Number(r.amount) > 0
    );
    if (valid.length === 0) {
      toast.error("Enter at least one account opening balance.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/workspace/finance/journals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "OPENING_BALANCE",
          branchId: selectedBranchId !== "ALL" ? selectedBranchId : null,
          asOfDate: openingDate,
          notes: openingNotes.trim(),
          idempotencyKey: openingKey,
          balances: valid.map((r) => ({
            accountId: r.accountId,
            amount: Number(r.amount),
            side: r.side,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not post opening balance");
      toast.success(`Opening balance ${json.entry.referenceNumber} posted.`);
      setOpeningOpen(false);
      setOpeningKey(makeKey("opb"));
      loadFinance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to post");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitReversal(e: React.FormEvent) {
    e.preventDefault();
    if (!reverseTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/workspace/finance/journals/${reverseTarget.id}/reverse`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reverseReason.trim() }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Reversal failed");
      toast.success(`Reversal ${json.reversal.referenceNumber} posted.`);
      setReverseTarget(null);
      setDetailEntry(null);
      setReverseReason("");
      loadFinance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reversal failed");
    } finally {
      setSubmitting(false);
    }
  }

  function exportTransactionsCsv() {
    downloadExcelCsv(
      `ozorko-journal-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Ref #",
        "Date",
        "Branch",
        "Source Module",
        "Event Type",
        "Description",
        "Debit Total",
        "Credit Total",
        "Status",
        "Created By",
      ],
      entries.map((e) => [
        e.referenceNumber,
        formatDate(e.transactionDate, true),
        e.branchName,
        e.sourceModule,
        e.eventType,
        e.description,
        (e.totalDebitMinor / 100).toFixed(2),
        (e.totalCreditMinor / 100).toFixed(2),
        e.status,
        e.createdByName,
      ])
    );
  }

  function printStatementPdf() {
    if (!statements) return;
    const pnl = statements.profitAndLoss;
    const bs = statements.balanceSheet;
    openPrintableHtmlDocument(
      `${organization.name} — Financial Statements`,
      `<h1>${organization.name} — Financial Statements</h1>
      <div class="meta">Generated ${formatDate(new Date(), true)} ${
        startDate || endDate ? `• Range: ${startDate || "Start"} to ${endDate || "Today"}` : "• All Periods"
      }</div>
      <h2>Profit & Loss</h2>
      <table>
        <thead><tr><th>Account</th><th class="right">Amount</th></tr></thead>
        <tbody>
          ${pnl.revenueAccounts
            .filter((r) => r.balanceMinor !== 0)
            .map((r) => `<tr><td>${r.code} ${r.name}</td><td class="right">${formatMoney(r.balanceMinor, organization.currency)}</td></tr>`)
            .join("")}
          <tr><th>Total Revenue</th><th class="right">${formatMoney(pnl.totalRevenueMinor, organization.currency)}</th></tr>
          ${pnl.expenseAccounts
            .filter((r) => r.balanceMinor !== 0)
            .map((r) => `<tr><td>${r.code} ${r.name}</td><td class="right">-${formatMoney(r.balanceMinor, organization.currency)}</td></tr>`)
            .join("")}
          <tr><th>Net Profit / (Loss)</th><th class="right">${formatMoney(pnl.netProfitMinor, organization.currency)}</th></tr>
        </tbody>
      </table>
      <h2 style="margin-top:20px;">Balance Sheet</h2>
      <table>
        <tbody>
          <tr><th>Total Assets</th><td class="right"><strong>${formatMoney(bs.totalAssetsMinor, organization.currency)}</strong></td></tr>
          <tr><th>Total Liabilities</th><td class="right">${formatMoney(bs.totalLiabilitiesMinor, organization.currency)}</td></tr>
          <tr><th>Total Equity (incl. Net Income)</th><td class="right">${formatMoney(bs.totalEquityMinor, organization.currency)}</td></tr>
          <tr><th>Liabilities + Equity</th><td class="right"><strong>${formatMoney(bs.totalLiabilitiesAndEquityMinor, organization.currency)}</strong></td></tr>
        </tbody>
      </table>`
    );
  }

  if (loading && !statements) return <PageSkeleton />;

  const kpis = statements?.kpis;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance & Double-Entry Accounting"
        description="Unified financial transactions, double-entry journal, general ledger, Profit & Loss, Balance Sheet, and Trial Balance."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/workspace/finance/accounts">
              <Button variant="outline" size="sm">
                <Landmark className="h-3.5 w-3.5" />
                Chart of Accounts
              </Button>
            </Link>
            <Button variant="outline" size="sm" onClick={exportTransactionsCsv}>
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={printStatementPdf}>
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </Button>
            {isAdmin && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setOpeningOpen(true)}
                >
                  Opening Balance
                </Button>
                <Button size="sm" onClick={() => setManualOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Manual Journal
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Historical Event Reconciliation Banner */}
      {isAdmin && statements && statements.unpostedEventsCount > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs">
          <div>
            <p className="font-bold text-amber-900 dark:text-amber-200">
              {statements.unpostedEventsCount} historical operational event(s) awaiting ledger reconciliation
            </p>
            <p className="text-amber-800 dark:text-amber-300 mt-0.5">
              Post unposted historical sales, inventory, payroll, and expense events idempotently into double-entry journals.
            </p>
          </div>
          <Button size="sm" loading={reconciling} onClick={handleReconcile}>
            <RefreshCw className="h-3.5 w-3.5" />
            Reconcile Now
          </Button>
        </div>
      )}

      {/* Financial Overview KPI Strip */}
      {kpis && (
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
          <Card className="p-3.5">
            <p className="text-[11px] text-[var(--text-muted)]">Cash on Hand</p>
            <p className="mt-1 text-base font-extrabold">
              {formatMoney(kpis.cashBalanceMinor, organization.currency)}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] text-[var(--text-muted)]">Bank & Card</p>
            <p className="mt-1 text-base font-extrabold">
              {formatMoney(kpis.bankBalanceMinor, organization.currency)}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] text-[var(--text-muted)]">Receivables (AR)</p>
            <p className="mt-1 text-base font-extrabold text-amber-600">
              {formatMoney(kpis.accountsReceivableMinor, organization.currency)}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] text-[var(--text-muted)]">Payables (AP)</p>
            <p className="mt-1 text-base font-extrabold text-red-600">
              {formatMoney(
                kpis.accountsPayableMinor + kpis.salariesPayableMinor,
                organization.currency
              )}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] text-[var(--text-muted)]">Period Revenue</p>
            <p className="mt-1 text-base font-extrabold text-emerald-600">
              {formatMoney(kpis.periodRevenueMinor, organization.currency)}
            </p>
          </Card>
          <Card className="p-3.5">
            <p className="text-[11px] text-[var(--text-muted)]">Period Expenses</p>
            <p className="mt-1 text-base font-extrabold">
              {formatMoney(kpis.periodExpensesMinor, organization.currency)}
            </p>
          </Card>
          <Card className="p-3.5 border-[var(--brand-border)] bg-[var(--brand-soft)]/35">
            <p className="text-[11px] text-[var(--text-muted)]">Net Profit</p>
            <p
              className={`mt-1 text-base font-extrabold ${
                kpis.periodNetProfitMinor >= 0
                  ? "text-[var(--brand-text)]"
                  : "text-red-600"
              }`}
            >
              {formatMoney(kpis.periodNetProfitMinor, organization.currency)}
            </p>
          </Card>
        </div>
      )}

      {/* Navigation Tabs + Date Range */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "transactions", label: "Transactions & Journals", icon: ArrowLeftRight },
                { id: "ledger", label: "General Ledger", icon: BookOpen },
                { id: "pnl", label: "Profit & Loss", icon: FileSpreadsheet },
                { id: "balance_sheet", label: "Balance Sheet", icon: Scale },
                { id: "trial_balance", label: "Trial Balance", icon: CheckCircle2 },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    tab === t.id
                      ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                      : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="w-36 h-9 text-xs"
            />
            <span className="text-xs text-[var(--text-muted)]">to</span>
            <Input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="w-36 h-9 text-xs"
            />
          </div>
        </div>

        {/* Extra Filters for Transactions / General Ledger */}
        {(tab === "transactions" || tab === "ledger") && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-[var(--border-subtle)]">
            <div className="relative lg:col-span-2">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Search ref #, description, account..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9 h-9 text-xs"
              />
            </div>

            {tab === "ledger" ? (
              <Select
                aria-label="Filter by account"
                value={ledgerAccountId}
                onChange={(e) => {
                  setLedgerAccountId(e.target.value);
                  setPage(1);
                }}
                className="h-9 text-xs"
              >
                <option value="ALL">All Accounts</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </Select>
            ) : (
              <Select
                aria-label="Source module filter"
                value={sourceModule}
                onChange={(e) => {
                  setSourceModule(e.target.value);
                  setPage(1);
                }}
                className="h-9 text-xs"
              >
                <option value="ALL">All Modules</option>
                <option value="pos_terminal">POS Terminal</option>
                <option value="order_desk">Order Desk (Refunds)</option>
                <option value="customer_credit">Customer Credit</option>
                <option value="installments">Installments</option>
                <option value="vendors">Vendors & Purchases</option>
                <option value="salary_payments">Payroll</option>
                <option value="expense_approvals">Expenses</option>
                <option value="expense_payments">Expense Payments</option>
                <option value="transactions">Manual / Opening</option>
              </Select>
            )}

            <Select
              aria-label="Status filter"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 text-xs"
            >
              <option value="ALL">All Statuses</option>
              <option value="POSTED">Posted</option>
              <option value="REVERSED">Reversed</option>
            </Select>

            <Select
              aria-label="Sort entries"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-9 text-xs"
            >
              <option value="date_desc">Newest First</option>
              <option value="date_asc">Oldest First</option>
              <option value="amount_desc">Largest Amount</option>
              <option value="amount_asc">Smallest Amount</option>
            </Select>
          </div>
        )}
      </Card>

      {/* TAB 1 & 2: Transactions / General Ledger */}
      {(tab === "transactions" || tab === "ledger") && (
        <Card className="overflow-hidden">
          {entries.length === 0 ? (
            <EmptyState
              icon={<ArrowLeftRight className="h-5 w-5" />}
              title="No journal entries found"
              description="Operational sales, purchases, payroll, and expenses automatically post balanced entries here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Ref #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Description & Lines</th>
                    <th className="px-4 py-3">Source / Type</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {entries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="px-4 py-3 font-mono text-xs font-bold">
                        {entry.referenceNumber}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)] whitespace-nowrap">
                        {formatDate(entry.transactionDate, true)}
                        <p className="text-[11px]">{entry.branchName}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-xs text-[var(--text-primary)]">
                          {entry.description}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {entry.lines
                            .map(
                              (l) =>
                                `${l.debitMinor > 0 ? "Dr" : "Cr"} ${l.accountCode} ${l.accountName}`
                            )
                            .join(" • ")}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <Badge variant="outline">
                          {entry.eventType.replace(/_/g, " ")}
                        </Badge>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {entry.createdByName}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-bold">
                        {formatMoney(entry.totalDebitMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            entry.status === "POSTED" ? "success" : "warning"
                          }
                        >
                          {entry.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailEntry(entry)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--border-subtle)] text-xs">
              <span className="text-[var(--text-muted)]">
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: Profit & Loss */}
      {tab === "pnl" && statements && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-8 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h2 className="text-base font-bold">Profit & Loss Statement</h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Accrual-basis income statement derived from posted double-entry journals
                </p>
              </div>
              <Badge
                variant={
                  statements.profitAndLoss.netProfitMinor >= 0
                    ? "success"
                    : "danger"
                }
              >
                Net:{" "}
                {formatMoney(
                  statements.profitAndLoss.netProfitMinor,
                  organization.currency
                )}
              </Badge>
            </div>

            <div className="space-y-3 text-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                Revenue
              </p>
              {statements.profitAndLoss.revenueAccounts.map((a) => (
                <div key={a.accountId} className="flex justify-between text-xs">
                  <span>
                    <span className="font-mono text-[var(--text-muted)] mr-2">
                      {a.code}
                    </span>
                    {a.name}
                  </span>
                  <span className="font-semibold">
                    {formatMoney(a.balanceMinor, organization.currency)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between font-bold border-t border-[var(--border-subtle)] pt-2">
                <span>Total Revenue</span>
                <span className="text-emerald-600">
                  {formatMoney(
                    statements.profitAndLoss.totalRevenueMinor,
                    organization.currency
                  )}
                </span>
              </div>

              <p className="text-xs font-bold uppercase tracking-wider text-amber-600 pt-3">
                Cost of Goods Sold & Operating Expenses
              </p>
              {statements.profitAndLoss.expenseAccounts.map((a) => (
                <div key={a.accountId} className="flex justify-between text-xs">
                  <span>
                    <span className="font-mono text-[var(--text-muted)] mr-2">
                      {a.code}
                    </span>
                    {a.name}
                  </span>
                  <span className="font-semibold">
                    {formatMoney(a.balanceMinor, organization.currency)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between font-bold border-t border-[var(--border-subtle)] pt-2">
                <span>Total Expenses</span>
                <span>
                  {formatMoney(
                    statements.profitAndLoss.totalExpensesMinor,
                    organization.currency
                  )}
                </span>
              </div>

              <div className="rounded-xl bg-[var(--brand-soft)]/50 border border-[var(--brand-border)] p-3.5 space-y-1.5 mt-3">
                <div className="flex justify-between text-xs">
                  <span>Gross Profit (Revenue − COGS)</span>
                  <span className="font-bold">
                    {formatMoney(
                      statements.profitAndLoss.grossProfitMinor,
                      organization.currency
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-base font-extrabold">
                  <span>Net Profit / (Loss)</span>
                  <span
                    className={
                      statements.profitAndLoss.netProfitMinor >= 0
                        ? "text-[var(--brand-text)]"
                        : "text-red-600"
                    }
                  >
                    {formatMoney(
                      statements.profitAndLoss.netProfitMinor,
                      organization.currency
                    )}
                  </span>
                </div>
              </div>
            </div>
          </Card>

          <Card className="lg:col-span-4 p-5 space-y-3">
            <h3 className="text-sm font-bold">Cash Flow Summary</h3>
            <p className="text-xs text-[var(--text-muted)]">
              Cash (1010) & Bank/Card (1020) movements
            </p>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span>Total Inflows</span>
                <span className="font-bold text-emerald-600">
                  +{formatMoney(statements.cashFlow.totalInflowMinor, organization.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Total Outflows</span>
                <span className="font-bold text-red-600">
                  -{formatMoney(statements.cashFlow.totalOutflowMinor, organization.currency)}
                </span>
              </div>
              <div className="flex justify-between font-extrabold pt-2 border-t border-[var(--border-subtle)]">
                <span>Net Cash Change</span>
                <span>
                  {formatMoney(statements.cashFlow.netCashFlowMinor, organization.currency)}
                </span>
              </div>
            </div>
            <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
              {statements.cashFlow.activities.map((act) => (
                <div key={act.eventType} className="flex justify-between text-[11px]">
                  <span className="text-[var(--text-secondary)] truncate pr-2">
                    {act.label}
                  </span>
                  <span
                    className={`font-semibold shrink-0 ${
                      act.netMinor >= 0 ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    {act.netMinor >= 0 ? "+" : ""}
                    {formatMoney(act.netMinor, organization.currency)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: Balance Sheet */}
      {tab === "balance_sheet" && statements && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Balance Sheet</h2>
            <Badge
              variant={
                statements.balanceSheet.isBalanced ? "success" : "danger"
              }
            >
              {statements.balanceSheet.isBalanced
                ? "Balanced: Assets = Liabilities + Equity"
                : "Out of Balance"}
            </Badge>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--brand-text)]">
                Assets
              </h3>
              {statements.balanceSheet.assetAccounts.map((a) => (
                <div key={a.accountId} className="flex justify-between text-xs">
                  <span>
                    <span className="font-mono text-[var(--text-muted)] mr-2">
                      {a.code}
                    </span>
                    {a.name}
                  </span>
                  <span className="font-semibold">
                    {formatMoney(a.balanceMinor, organization.currency)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between font-extrabold text-sm pt-2 border-t border-[var(--border-subtle)]">
                <span>Total Assets</span>
                <span>
                  {formatMoney(
                    statements.balanceSheet.totalAssetsMinor,
                    organization.currency
                  )}
                </span>
              </div>
            </Card>

            <Card className="p-5 space-y-4">
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-600">
                  Liabilities
                </h3>
                {statements.balanceSheet.liabilityAccounts.map((a) => (
                  <div key={a.accountId} className="flex justify-between text-xs">
                    <span>
                      <span className="font-mono text-[var(--text-muted)] mr-2">
                        {a.code}
                      </span>
                      {a.name}
                    </span>
                    <span className="font-semibold">
                      {formatMoney(a.balanceMinor, organization.currency)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between font-bold text-xs pt-1 border-t border-[var(--border-subtle)]">
                  <span>Total Liabilities</span>
                  <span>
                    {formatMoney(
                      statements.balanceSheet.totalLiabilitiesMinor,
                      organization.currency
                    )}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  Equity
                </h3>
                {statements.balanceSheet.equityAccounts.map((a) => (
                  <div key={a.accountId} className="flex justify-between text-xs">
                    <span>
                      <span className="font-mono text-[var(--text-muted)] mr-2">
                        {a.code}
                      </span>
                      {a.name}
                    </span>
                    <span className="font-semibold">
                      {formatMoney(a.balanceMinor, organization.currency)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between text-xs">
                  <span className="italic">Current Net Profit / (Loss)</span>
                  <span className="font-semibold">
                    {formatMoney(
                      statements.balanceSheet.currentNetProfitMinor,
                      organization.currency
                    )}
                  </span>
                </div>
                <div className="flex justify-between font-extrabold text-sm pt-2 border-t border-[var(--border-subtle)]">
                  <span>Total Liabilities & Equity</span>
                  <span>
                    {formatMoney(
                      statements.balanceSheet.totalLiabilitiesAndEquityMinor,
                      organization.currency
                    )}
                  </span>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* TAB 5: Trial Balance */}
      {tab === "trial_balance" && statements && (
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
            <h2 className="text-sm font-bold">Trial Balance</h2>
            <Badge
              variant={statements.trialBalance.isBalanced ? "success" : "danger"}
            >
              {statements.trialBalance.isBalanced ? "Debits = Credits ✓" : "Unbalanced"}
            </Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Account Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Total Debit</th>
                  <th className="px-4 py-3 text-right">Total Credit</th>
                  <th className="px-4 py-3 text-right">Net Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {statements.trialBalance.rows.map((r) => (
                  <tr key={r.accountId}>
                    <td className="px-4 py-2.5 font-mono text-xs font-bold">{r.code}</td>
                    <td className="px-4 py-2.5 text-xs font-semibold">{r.name}</td>
                    <td className="px-4 py-2.5 text-xs">
                      <Badge variant="outline">{r.category}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs">
                      {formatMoney(r.debitMinor, organization.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs">
                      {formatMoney(r.creditMinor, organization.currency)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs font-bold">
                      {formatMoney(r.balanceMinor, organization.currency)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-[var(--bg-subtle)]/60 font-extrabold text-xs">
                  <td colSpan={3} className="px-4 py-3">
                    TOTALS
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatMoney(
                      statements.trialBalance.totalDebitMinor,
                      organization.currency
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatMoney(
                      statements.trialBalance.totalCreditMinor,
                      organization.currency
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Inspect Journal Entry Modal */}
      <Modal
        open={Boolean(detailEntry)}
        onClose={() => setDetailEntry(null)}
        title={`Journal Entry — ${detailEntry?.referenceNumber || ""}`}
        description={
          detailEntry
            ? `${formatDate(detailEntry.transactionDate, true)} • ${detailEntry.branchName}`
            : ""
        }
        size="lg"
      >
        {detailEntry && (
          <div className="space-y-4">
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 text-xs space-y-1">
              <p className="font-bold text-[var(--text-primary)]">
                {detailEntry.description}
              </p>
              <p className="text-[var(--text-muted)]">
                Source: {detailEntry.sourceModule} ({detailEntry.eventType}) • Posted
                by {detailEntry.createdByName}
              </p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[var(--border-default)]">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[var(--bg-subtle)] text-left uppercase text-[var(--text-muted)]">
                    <th className="px-3 py-2">Account</th>
                    <th className="px-3 py-2">Memo</th>
                    <th className="px-3 py-2 text-right">Debit</th>
                    <th className="px-3 py-2 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {detailEntry.lines.map((l, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2 font-semibold">
                        <span className="font-mono text-[var(--text-muted)] mr-1.5">
                          {l.accountCode}
                        </span>
                        {l.accountName}
                      </td>
                      <td className="px-3 py-2 text-[var(--text-muted)]">
                        {l.memo || "—"}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {l.debitMinor > 0
                          ? formatMoney(l.debitMinor, organization.currency)
                          : "—"}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">
                        {l.creditMinor > 0
                          ? formatMoney(l.creditMinor, organization.currency)
                          : "—"}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[var(--bg-subtle)]/60 font-extrabold">
                    <td colSpan={2} className="px-3 py-2">
                      Balanced Totals
                    </td>
                    <td className="px-3 py-2 text-right">
                      {formatMoney(detailEntry.totalDebitMinor, organization.currency)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {formatMoney(detailEntry.totalCreditMinor, organization.currency)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <div>
                {sourceRouteForModule(detailEntry.sourceModule) && (
                  <Link href={sourceRouteForModule(detailEntry.sourceModule)!}>
                    <Button variant="outline" size="sm">
                      Open Source Module
                    </Button>
                  </Link>
                )}
              </div>
              <div className="flex items-center gap-2">
                {isAdmin && detailEntry.status === "POSTED" && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      setReverseTarget(detailEntry);
                      setReverseReason("");
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reverse Entry
                  </Button>
                )}
                <Button variant="outline" onClick={() => setDetailEntry(null)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Reverse Entry Modal */}
      <Modal
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        title={`Reverse ${reverseTarget?.referenceNumber || ""}`}
        description="Posts an offsetting reversal journal entry without deleting or altering historical records."
        size="sm"
      >
        <form onSubmit={submitReversal} className="space-y-4">
          <FormField label="Reversal Reason" required>
            <Textarea
              required
              rows={3}
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReverseTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={submitting}>
              Post Reversal
            </Button>
          </div>
        </form>
      </Modal>

      {/* Manual Double-Entry Journal Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Post Manual Journal Entry"
        description="Total debits must equal total credits. Posted entries are immutable."
        size="lg"
      >
        <form onSubmit={submitManualJournal} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <FormField label="Description" required>
                <Input
                  required
                  placeholder="e.g. Owner capital injection, Petty cash transfer"
                  value={manualDesc}
                  onChange={(e) => setManualDesc(e.target.value)}
                />
              </FormField>
            </div>
            <FormField label="Transaction Date">
              <Input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
              />
            </FormField>
          </div>

          <div className="space-y-2">
            {manualLines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 items-center"
              >
                <div className="col-span-5">
                  <Select
                    aria-label={`Account line ${idx + 1}`}
                    value={line.accountId}
                    onChange={(e) =>
                      setManualLines((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, accountId: e.target.value } : x
                        )
                      )
                    }
                  >
                    <option value="">Select Account...</option>
                    {accounts
                      .filter((a) => a.status === "ACTIVE")
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {a.name}
                        </option>
                      ))}
                  </Select>
                </div>
                <div className="col-span-3">
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    placeholder="Debit"
                    value={line.debit}
                    onChange={(e) =>
                      setManualLines((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? { ...x, debit: e.target.value, credit: "" }
                            : x
                        )
                      )
                    }
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    type="number"
                    step="0.01"
                    min={0}
                    placeholder="Credit"
                    value={line.credit}
                    onChange={(e) =>
                      setManualLines((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? { ...x, credit: e.target.value, debit: "" }
                            : x
                        )
                      )
                    }
                  />
                </div>
                <div className="col-span-1 flex justify-end">
                  {manualLines.length > 2 && (
                    <button
                      type="button"
                      onClick={() =>
                        setManualLines((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-red-500 p-1 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setManualLines((prev) => [
                  ...prev,
                  { accountId: "", debit: "", credit: "", memo: "" },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Add Line
            </Button>
          </div>

          <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 flex items-center justify-between text-xs">
            <span>
              Debits:{" "}
              <strong>{formatMoney(manualTotals.debit, organization.currency)}</strong>{" "}
              | Credits:{" "}
              <strong>{formatMoney(manualTotals.credit, organization.currency)}</strong>
            </span>
            <Badge variant={manualTotals.balanced ? "success" : "warning"}>
              {manualTotals.balanced ? "Balanced ✓" : "Must Balance"}
            </Badge>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setManualOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={submitting}
              disabled={!manualTotals.balanced}
            >
              Post Journal Entry
            </Button>
          </div>
        </form>
      </Modal>

      {/* Opening Balances Modal */}
      <Modal
        open={openingOpen}
        onClose={() => setOpeningOpen(false)}
        title="Post Controlled Opening Balances"
        description="Offsets net opening assets/liabilities against Owner Capital (3010) rather than recognizing old balances as revenue."
        size="lg"
      >
        <form onSubmit={submitOpeningBalances} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="As-of Date">
              <Input
                type="date"
                value={openingDate}
                onChange={(e) => setOpeningDate(e.target.value)}
              />
            </FormField>
            <FormField label="Notes">
              <Input
                value={openingNotes}
                onChange={(e) => setOpeningNotes(e.target.value)}
              />
            </FormField>
          </div>

          <div className="space-y-2">
            {openingRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-6">
                  <Select
                    value={row.accountId}
                    onChange={(e) =>
                      setOpeningRows((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, accountId: e.target.value } : x
                        )
                      )
                    }
                  >
                    <option value="">Select Account...</option>
                    {accounts
                      .filter(
                        (a) =>
                          a.status === "ACTIVE" &&
                          a.category !== "REVENUE" &&
                          a.category !== "EXPENSE"
                      )
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {a.name} ({a.category})
                        </option>
                      ))}
                  </Select>
                </div>
                <div className="col-span-3">
                  <Input
                    type="number"
                    step="0.01"
                    min={0.01}
                    placeholder="Amount"
                    value={row.amount}
                    onChange={(e) =>
                      setOpeningRows((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, amount: e.target.value } : x
                        )
                      )
                    }
                  />
                </div>
                <div className="col-span-3">
                  <Select
                    value={row.side}
                    onChange={(e) =>
                      setOpeningRows((prev) =>
                        prev.map((x, i) =>
                          i === idx
                            ? { ...x, side: e.target.value as "DEBIT" | "CREDIT" }
                            : x
                        )
                      )
                    }
                  >
                    <option value="DEBIT">Debit</option>
                    <option value="CREDIT">Credit</option>
                  </Select>
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setOpeningRows((prev) => [
                  ...prev,
                  { accountId: "", amount: "", side: "DEBIT" },
                ])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              Add Account Balance
            </Button>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpeningOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Post Opening Balances
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
