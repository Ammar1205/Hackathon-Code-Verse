"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Download, Eye, Printer, Receipt, Search, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { FormField, Input, Select, Textarea } from "@/components/ui/form-field";
import { EmptyState, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { downloadExcelCsv, openPrintableHtmlDocument } from "@/lib/export";

interface ExpenseRow {
  id: string;
  expenseNumber: string;
  branchName: string;
  categoryName: string;
  title: string;
  description: string;
  amountMinor: number;
  paidAmountMinor: number;
  remainingAmountMinor: number;
  expenseDate: string;
  receiptUrl: string | null;
  submittedByName: string;
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED";
  approvedByName: string;
  approvalRemarks: string;
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "PAID";
}

export default function ExpenseApprovalsPage() {
  const { organization, selectedBranchId } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [canApprove, setCanApprove] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [summary, setSummary] = useState({
    totalExpensesMinor: 0,
    pendingApprovalsCount: 0,
    approvedMinor: 0,
    paidMinor: 0,
    unpaidApprovedMinor: 0,
    todayExpensesMinor: 0,
  });

  const [detail, setDetail] = useState<ExpenseRow | null>(null);
  const [remarks, setRemarks] = useState("");
  const [reviewing, setReviewing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ scope: "APPROVALS", limit: "50" });
      if (selectedBranchId && selectedBranchId !== "ALL") {
        qs.set("branchId", selectedBranchId);
      }
      if (search.trim()) qs.set("search", search.trim());
      if (categoryFilter !== "ALL") qs.set("categoryId", categoryFilter);
      if (statusFilter !== "ALL") qs.set("approvalStatus", statusFilter);

      const res = await fetch(`/api/workspace/expenses?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load expenses");
      setCanApprove(Boolean(json.canApprove));
      setSummary(json.summary);
      setCategories(json.categories || []);
      setExpenses(json.expenses || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load approvals");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, search, categoryFilter, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleReview(action: "APPROVE" | "REJECT") {
    if (!detail) return;
    setReviewing(true);
    try {
      const res = await fetch(`/api/workspace/expenses/${detail.id}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, approvalRemarks: remarks.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Review failed");
      toast.success(
        `${detail.expenseNumber} ${action === "APPROVE" ? "approved (ready for payment)" : "rejected"}.`
      );
      setDetail(null);
      setRemarks("");
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Review failed");
    } finally {
      setReviewing(false);
    }
  }

  function exportCsv() {
    downloadExcelCsv(
      `ozorko-expenses-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Expense #", "Date", "Title", "Category", "Branch", "Submitted By", "Amount", "Approval", "Payment"],
      expenses.map((e) => [
        e.expenseNumber,
        formatDate(e.expenseDate),
        e.title,
        e.categoryName,
        e.branchName,
        e.submittedByName,
        (e.amountMinor / 100).toFixed(2),
        e.approvalStatus,
        e.paymentStatus,
      ])
    );
  }

  if (loading && expenses.length === 0) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expense Approvals"
        description="Inspect submitted claims and receipts. Approval moves expenses to the payment queue without marking them paid."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="h-3.5 w-3.5" />
              Excel CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                openPrintableHtmlDocument(
                  `${organization.name} — Expense Report`,
                  `<h1>${organization.name} — Expense Report</h1>
                  <div class="meta">Generated ${formatDate(new Date(), true)} • Approved: ${formatMoney(summary.approvedMinor, organization.currency)} • Paid: ${formatMoney(summary.paidMinor, organization.currency)}</div>
                  <table><thead><tr><th>Expense #</th><th>Date</th><th>Title</th><th>Category</th><th>Submitted By</th><th class="right">Amount</th><th>Approval</th><th>Payment</th></tr></thead>
                  <tbody>${expenses
                    .map(
                      (e) =>
                        `<tr><td>${e.expenseNumber}</td><td>${formatDate(e.expenseDate)}</td><td>${e.title}</td><td>${e.categoryName}</td><td>${e.submittedByName}</td><td class="right"><strong>${formatMoney(e.amountMinor, organization.currency)}</strong></td><td>${e.approvalStatus}</td><td>${e.paymentStatus}</td></tr>`
                    )
                    .join("")}</tbody></table>`
                )
              }
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </Button>
          </div>
        }
      />

      {/* Expense Dashboard KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Expenses</p>
          <p className="mt-1.5 text-lg font-extrabold">
            {formatMoney(summary.totalExpensesMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Pending Approvals</p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-600">
            {summary.pendingApprovalsCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Approved</p>
          <p className="mt-1.5 text-lg font-extrabold text-[var(--brand-text)]">
            {formatMoney(summary.approvedMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Paid</p>
          <p className="mt-1.5 text-lg font-extrabold text-emerald-600">
            {formatMoney(summary.paidMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Unpaid Approved</p>
          <p className="mt-1.5 text-lg font-extrabold text-amber-600">
            {formatMoney(summary.unpaidApprovedMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Today&apos;s Expenses</p>
          <p className="mt-1.5 text-lg font-extrabold">
            {formatMoney(summary.todayExpensesMinor, organization.currency)}
          </p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search by expense #, title, submitter..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Category filter"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="w-full md:w-44"
        >
          <option value="ALL">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Approval status filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full md:w-40"
        >
          <option value="ALL">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </Select>
      </Card>

      {/* Approvals Table */}
      <Card className="overflow-hidden">
        {expenses.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-5 w-5" />}
            title="No expense requests found"
            description="Team member claims will appear here for review."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Expense #</th>
                  <th className="px-4 py-3">Title & Category</th>
                  <th className="px-4 py-3">Submitted By</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Approval</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold">
                      {e.expenseNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{e.title}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {e.categoryName} • {formatDate(e.expenseDate)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium">{e.submittedByName}</p>
                      <p className="text-[var(--text-muted)]">{e.branchName}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      {formatMoney(e.amountMinor, organization.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          e.approvalStatus === "APPROVED"
                            ? "success"
                            : e.approvalStatus === "REJECTED"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {e.approvalStatus}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          e.paymentStatus === "PAID"
                            ? "success"
                            : e.paymentStatus === "PARTIALLY_PAID"
                              ? "info"
                              : "neutral"
                        }
                      >
                        {e.paymentStatus.replace(/_/g, " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        variant={e.approvalStatus === "PENDING" ? "primary" : "ghost"}
                        onClick={() => {
                          setDetail(e);
                          setRemarks(e.approvalRemarks || "");
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {e.approvalStatus === "PENDING" ? "Review" : "View"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Expense Review Detail Modal */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={`Expense Claim — ${detail?.expenseNumber || ""}`}
        description={detail ? `${detail.title} (${detail.categoryName})` : ""}
        size="md"
      >
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 text-xs">
              <div>
                <span className="text-[var(--text-muted)]">Amount</span>
                <p className="text-base font-extrabold text-[var(--brand-text)]">
                  {formatMoney(detail.amountMinor, organization.currency)}
                </p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Submitted By</span>
                <p className="font-bold">{detail.submittedByName}</p>
                <p className="text-[var(--text-muted)]">{detail.branchName}</p>
              </div>
              <div className="col-span-2">
                <span className="text-[var(--text-muted)]">Description</span>
                <p className="mt-0.5 text-[var(--text-primary)]">
                  {detail.description || "No description provided."}
                </p>
              </div>
            </div>

            {detail.receiptUrl && (
              <div>
                <p className="text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                  Attached Receipt
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={detail.receiptUrl}
                  alt="Expense receipt"
                  className="max-h-56 w-full object-contain rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)]"
                />
              </div>
            )}

            {detail.approvalStatus === "PENDING" && canApprove ? (
              <>
                <FormField label="Approval / Rejection Remarks">
                  <Textarea
                    rows={2}
                    placeholder="Add review notes (required when rejecting)..."
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                </FormField>
                <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  <Button
                    variant="danger"
                    loading={reviewing}
                    onClick={() => handleReview("REJECT")}
                  >
                    <X className="h-4 w-4" />
                    Reject
                  </Button>
                  <Button
                    loading={reviewing}
                    onClick={() => handleReview("APPROVE")}
                  >
                    <Check className="h-4 w-4" />
                    Approve Expense
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex justify-end">
                <Button variant="outline" onClick={() => setDetail(null)}>
                  Close
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
