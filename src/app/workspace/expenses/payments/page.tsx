"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Banknote, Download, Printer, Wallet } from "lucide-react";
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

interface ApprovedExpenseRow {
  id: string;
  expenseNumber: string;
  branchName: string;
  categoryName: string;
  title: string;
  amountMinor: number;
  paidAmountMinor: number;
  remainingAmountMinor: number;
  expenseDate: string;
  submittedByName: string;
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "PAID";
}

interface ExpensePaymentRow {
  id: string;
  receiptNumber: string;
  expenseNumber: string;
  expenseTitle: string;
  branchName: string;
  amountMinor: number;
  paymentMethod: string;
  paymentAccount: string;
  paymentReference: string;
  paidAt: string;
  recordedByName: string;
}

function makeKey() {
  return `expp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function ExpensePaymentsPage() {
  const { organization, selectedBranchId } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"payable" | "history">("payable");
  const [summary, setSummary] = useState({
    approvedMinor: 0,
    paidMinor: 0,
    unpaidApprovedMinor: 0,
  });
  const [expenses, setExpenses] = useState<ApprovedExpenseRow[]>([]);
  const [history, setHistory] = useState<ExpensePaymentRow[]>([]);

  // Payment Modal
  const [target, setTarget] = useState<ApprovedExpenseRow | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"CASH" | "CARD" | "BANK_TRANSFER" | "OTHER">("CASH");
  const [account, setAccount] = useState("Petty Cash");
  const [reference, setReference] = useState("");
  const [paidAt, setPaidAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(makeKey);
  const [saving, setSaving] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ scope: "PAYMENTS", limit: "60" });
      if (selectedBranchId && selectedBranchId !== "ALL") {
        qs.set("branchId", selectedBranchId);
      }
      const res = await fetch(`/api/workspace/expenses?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load payments");
      setSummary(json.summary);
      setExpenses(json.expenses || []);
      setHistory(json.paymentHistory || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load payments");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  function openPayModal(e: ApprovedExpenseRow) {
    setTarget(e);
    setAmount(String(e.remainingAmountMinor / 100));
    setMethod("CASH");
    setAccount("Petty Cash");
    setReference("");
    setPaidAt(new Date().toISOString().slice(0, 10));
    setNotes("");
    setIdempotencyKey(makeKey());
  }

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/workspace/expenses/${target.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: Number(amount),
          paymentMethod: method,
          paymentAccount: account.trim() || "Petty Cash",
          paymentReference: reference.trim(),
          paidAt,
          idempotencyKey,
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Payment failed");
      toast.success(`Expense payment ${json.payment.receiptNumber} recorded.`);
      setTarget(null);
      loadPayments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setSaving(false);
    }
  }

  function exportCsv() {
    downloadExcelCsv(
      `ozorko-expense-payments-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Receipt #", "Expense #", "Title", "Account", "Method", "Reference", "Date", "Amount", "Recorded By"],
      history.map((p) => [
        p.receiptNumber,
        p.expenseNumber,
        p.expenseTitle,
        p.paymentAccount,
        p.paymentMethod,
        p.paymentReference,
        formatDate(p.paidAt, true),
        (p.amountMinor / 100).toFixed(2),
        p.recordedByName,
      ])
    );
  }

  if (loading && expenses.length === 0 && history.length === 0) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expense Payments"
        description="Disburse approved expenses, track partial payouts, and emit single-source outflow financial events."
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
                  `${organization.name} — Expense Payment History`,
                  `<h1>${organization.name} — Expense Payments</h1>
                  <div class="meta">Generated ${formatDate(new Date(), true)} • Total Paid: ${formatMoney(summary.paidMinor, organization.currency)}</div>
                  <table><thead><tr><th>Receipt #</th><th>Expense #</th><th>Title</th><th>Account</th><th>Method</th><th>Date</th><th class="right">Amount</th></tr></thead>
                  <tbody>${history
                    .map(
                      (p) =>
                        `<tr><td>${p.receiptNumber}</td><td>${p.expenseNumber}</td><td>${p.expenseTitle}</td><td>${p.paymentAccount}</td><td>${p.paymentMethod}</td><td>${formatDate(p.paidAt)}</td><td class="right"><strong>${formatMoney(p.amountMinor, organization.currency)}</strong></td></tr>`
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Approved Total</p>
          <p className="mt-1.5 text-xl font-extrabold">
            {formatMoney(summary.approvedMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Paid</p>
          <p className="mt-1.5 text-xl font-extrabold text-emerald-600">
            {formatMoney(summary.paidMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Remaining Unpaid Approved</p>
          <p className="mt-1.5 text-xl font-extrabold text-amber-600">
            {formatMoney(summary.unpaidApprovedMinor, organization.currency)}
          </p>
        </Card>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("payable")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === "payable"
              ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
              : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
          }`}
        >
          Approved Expenses ({expenses.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("history")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === "history"
              ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
              : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
          }`}
        >
          Payment History ({history.length})
        </button>
      </div>

      <Card className="overflow-hidden">
        {tab === "payable" ? (
          expenses.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title="No approved expenses awaiting payment"
              description="Approve expenses first in Expense Approvals before recording disbursements."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Expense #</th>
                    <th className="px-4 py-3">Title & Category</th>
                    <th className="px-4 py-3 text-right">Approved</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Remaining</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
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
                          {e.categoryName} • {e.branchName}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {formatMoney(e.amountMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3 text-right text-emerald-600 font-semibold">
                        {formatMoney(e.paidAmountMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-amber-600">
                        {formatMoney(e.remainingAmountMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            e.paymentStatus === "PAID"
                              ? "success"
                              : e.paymentStatus === "PARTIALLY_PAID"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {e.paymentStatus.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {e.remainingAmountMinor > 0 && (
                          <Button size="sm" onClick={() => openPayModal(e)}>
                            <Banknote className="h-3.5 w-3.5" />
                            Pay
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : history.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="No expense payments recorded yet"
            description="Completed expense payouts appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Expense</th>
                  <th className="px-4 py-3">Account & Method</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {history.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold">
                      {p.receiptNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{p.expenseTitle}</p>
                      <p className="text-xs font-mono text-[var(--text-muted)]">
                        {p.expenseNumber}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {p.paymentAccount} • {p.paymentMethod.replace(/_/g, " ")}
                      {p.paymentReference ? ` (${p.paymentReference})` : ""}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {formatDate(p.paidAt, true)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-600">
                      {formatMoney(p.amountMinor, organization.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title={`Pay Expense — ${target?.expenseNumber || ""}`}
        description="Cannot exceed remaining approved amount. Records a cash outflow financial event."
        size="md"
      >
        {target && (
          <form onSubmit={submitPayment} className="space-y-4">
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 flex justify-between text-xs">
              <span>{target.title}</span>
              <span className="font-extrabold text-amber-600">
                Remaining: {formatMoney(target.remainingAmountMinor, organization.currency)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label={`Amount (${organization.currency})`} required>
                <Input
                  type="number"
                  step="0.01"
                  min={0.01}
                  max={target.remainingAmountMinor / 100}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </FormField>
              <FormField label="Payment Date">
                <Input
                  type="date"
                  value={paidAt}
                  onChange={(e) => setPaidAt(e.target.value)}
                />
              </FormField>
              <FormField label="Payment Method">
                <Select
                  value={method}
                  onChange={(e) =>
                    setMethod(
                      e.target.value as "CASH" | "CARD" | "BANK_TRANSFER" | "OTHER"
                    )
                  }
                >
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer (Record)</option>
                  <option value="CARD">Card</option>
                  <option value="OTHER">Other</option>
                </Select>
              </FormField>
              <FormField label="Payment Account">
                <Select
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                >
                  <option value="Petty Cash">Petty Cash</option>
                  <option value="Branch Cash Drawer">Branch Cash Drawer</option>
                  <option value="Operating Bank Account">Operating Bank Account</option>
                  <option value="Owner Funds">Owner Funds</option>
                </Select>
              </FormField>
            </div>
            <FormField label="Payment Reference (Optional)">
              <Input
                placeholder="Voucher or cheque #"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </FormField>
            <FormField label="Notes (Optional)">
              <Textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Record Expense Payment
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
