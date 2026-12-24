"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Banknote,
  Download,
  Printer,
  RotateCcw,
  Wallet,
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
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { downloadExcelCsv, openPrintableHtmlDocument } from "@/lib/export";

interface CreditCustomerRow {
  id: string;
  customerCode: string;
  fullName: string;
  phone: string;
  creditLimitMinor: number;
  outstandingCreditMinor: number;
  overdueAmountMinor: number;
  isOverdue: boolean;
}

interface CreditEntryRow {
  id: string;
  customerId: string;
  customerName: string;
  referenceNumber: string;
  orderNumber: string | null;
  transactionType: string;
  debitMinor: number;
  creditMinor: number;
  previousBalanceMinor: number;
  newBalanceMinor: number;
  dueDate: string | null;
  paymentMethod: string | null;
  recordedByName: string;
  notes: string;
  createdAt: string;
}

function makeKey() {
  return `crep-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function CustomerCreditPage() {
  const { organization, user, selectedBranchId } = useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    totalCreditIssuedMinor: 0,
    totalCreditRecoveredMinor: 0,
    totalOutstandingMinor: 0,
    overdueCreditMinor: 0,
  });
  const [customers, setCustomers] = useState<CreditCustomerRow[]>([]);
  const [entries, setEntries] = useState<CreditEntryRow[]>([]);

  // Repayment Modal
  const [repayTarget, setRepayTarget] = useState<CreditCustomerRow | null>(null);
  const [repayAmount, setRepayAmount] = useState("");
  const [repayMethod, setRepayMethod] = useState<"CASH" | "CARD" | "OTHER">("CASH");
  const [repayNotes, setRepayNotes] = useState("");
  const [repayKey, setRepayKey] = useState(makeKey);
  const [submitting, setSubmitting] = useState(false);

  // Reversal Modal
  const [reverseTarget, setReverseTarget] = useState<CreditEntryRow | null>(null);
  const [reverseReason, setReverseReason] = useState("");

  const loadCredit = useCallback(async () => {
    setLoading(true);
    try {
      const qs =
        selectedBranchId && selectedBranchId !== "ALL"
          ? `?branchId=${encodeURIComponent(selectedBranchId)}`
          : "";
      const res = await fetch(`/api/workspace/customers/credit${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load credit ledger");
      setSummary(json.summary);
      setCustomers(json.customers || []);
      setEntries(json.entries || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load credit");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    loadCredit();
  }, [loadCredit]);

  function openRepayment(c: CreditCustomerRow) {
    setRepayTarget(c);
    setRepayAmount(String(c.outstandingCreditMinor / 100));
    setRepayMethod("CASH");
    setRepayNotes("");
    setRepayKey(makeKey());
  }

  async function submitRepayment(e: React.FormEvent) {
    e.preventDefault();
    if (!repayTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/workspace/customers/credit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REPAYMENT",
          customerId: repayTarget.id,
          branchId: selectedBranchId !== "ALL" ? selectedBranchId : undefined,
          amount: Number(repayAmount),
          paymentMethod: repayMethod,
          idempotencyKey: repayKey,
          notes: repayNotes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Repayment failed");

      toast.success(`Repayment ${json.entry.referenceNumber} recorded.`);
      printRepaymentReceipt(
        repayTarget.fullName,
        json.entry.referenceNumber,
        json.entry.creditMinor,
        json.entry.newBalanceMinor,
        repayMethod
      );
      setRepayTarget(null);
      loadCredit();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Repayment failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitReversal(e: React.FormEvent) {
    e.preventDefault();
    if (!reverseTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/workspace/customers/credit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REVERSAL",
          entryId: reverseTarget.id,
          reason: reverseReason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Reversal failed");
      toast.success(`Reversal ${json.entry.referenceNumber} posted.`);
      setReverseTarget(null);
      setReverseReason("");
      loadCredit();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reversal failed");
    } finally {
      setSubmitting(false);
    }
  }

  function printRepaymentReceipt(
    customerName: string,
    refNo: string,
    amountMinor: number,
    remainingMinor: number,
    method: string
  ) {
    openPrintableHtmlDocument(
      `Credit Repayment Receipt ${refNo}`,
      `<h1>${organization.name} — Credit Repayment Receipt</h1>
      <div class="meta">Receipt #: <strong>${refNo}</strong> • Date: ${formatDate(new Date(), true)}</div>
      <table>
        <tbody>
          <tr><th>Customer</th><td>${customerName}</td></tr>
          <tr><th>Collection Method</th><td>${method}</td></tr>
          <tr><th>Amount Collected</th><td><strong>${formatMoney(amountMinor, organization.currency)}</strong></td></tr>
          <tr><th>Remaining Receivable Balance</th><td><strong>${formatMoney(remainingMinor, organization.currency)}</strong></td></tr>
        </tbody>
      </table>
      <p style="margin-top:16px;font-size:11px;color:#555;">Recorded as a collection against customer receivables (not new sales revenue).</p>`
    );
  }

  function exportLedgerCsv() {
    downloadExcelCsv(
      `ozorko-credit-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Date", "Ref #", "Customer", "Type", "Debit", "Credit", "Balance", "Recorded By", "Notes"],
      entries.map((e) => [
        formatDate(e.createdAt, true),
        e.referenceNumber,
        e.customerName,
        e.transactionType,
        (e.debitMinor / 100).toFixed(2),
        (e.creditMinor / 100).toFixed(2),
        (e.newBalanceMinor / 100).toFixed(2),
        e.recordedByName,
        e.notes,
      ])
    );
  }

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customer Credit & Receivables"
        description="Track credit sales, monitor overdue balances, and record partial or full receivable collections."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={exportLedgerCsv}>
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                openPrintableHtmlDocument(
                  `${organization.name} — Customer Credit Balances`,
                  `<h1>${organization.name} — Outstanding Credit Summary</h1>
                  <div class="meta">Generated ${formatDate(new Date(), true)} • Total Outstanding: ${formatMoney(summary.totalOutstandingMinor, organization.currency)}</div>
                  <table><thead><tr><th>Customer</th><th>Phone</th><th class="right">Credit Limit</th><th class="right">Outstanding</th><th>Status</th></tr></thead>
                  <tbody>${customers
                    .map(
                      (c) =>
                        `<tr><td>${c.fullName} (${c.customerCode})</td><td>${c.phone}</td><td class="right">${formatMoney(c.creditLimitMinor, organization.currency)}</td><td class="right"><strong>${formatMoney(c.outstandingCreditMinor, organization.currency)}</strong></td><td>${c.isOverdue ? "OVERDUE" : "CURRENT"}</td></tr>`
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

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Credit Issued</p>
          <p className="mt-1.5 text-xl font-extrabold text-[var(--text-primary)]">
            {formatMoney(summary.totalCreditIssuedMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Credit Recovered</p>
          <p className="mt-1.5 text-xl font-extrabold text-emerald-600">
            {formatMoney(summary.totalCreditRecoveredMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Outstanding</p>
          <p className="mt-1.5 text-xl font-extrabold text-amber-600">
            {formatMoney(summary.totalOutstandingMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Overdue Credit</span>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </div>
          <p className="mt-1.5 text-xl font-extrabold text-red-600">
            {formatMoney(summary.overdueCreditMinor, organization.currency)}
          </p>
        </Card>
      </div>

      {/* Customer-Wise Outstanding Balances */}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Customer Receivable Balances
          </h2>
          <span className="text-xs text-[var(--text-muted)]">
            {customers.length} accounts
          </span>
        </div>
        {customers.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="No outstanding customer credit"
            description="Credit sales completed in POS will appear here for collection tracking."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3 text-right">Credit Limit</th>
                  <th className="px-4 py-3 text-right">Outstanding</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <Link
                        href={`/workspace/customers/${c.id}`}
                        className="font-bold hover:text-[var(--brand-text)]"
                      >
                        {c.fullName}
                      </Link>
                      <p className="text-xs font-mono text-[var(--text-muted)]">
                        {c.customerCode}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">{c.phone}</td>
                    <td className="px-4 py-3 text-right text-xs">
                      {c.creditLimitMinor > 0
                        ? formatMoney(c.creditLimitMinor, organization.currency)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-amber-600">
                      {formatMoney(
                        c.outstandingCreditMinor,
                        organization.currency
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {c.outstandingCreditMinor === 0 ? (
                        <Badge variant="success">Settled</Badge>
                      ) : c.isOverdue ? (
                        <Badge variant="danger">Overdue</Badge>
                      ) : (
                        <Badge variant="warning">Outstanding</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {c.outstandingCreditMinor > 0 && (
                        <Button size="sm" onClick={() => openRepayment(c)}>
                          <Banknote className="h-3.5 w-3.5" />
                          Record Repayment
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Immutable Credit Ledger */}
      <Card className="overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border-subtle)]">
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            Immutable Credit Ledger
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Financial entries are append-only. Authorized admins can post reversal entries for corrections.
          </p>
        </div>
        {entries.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="No ledger entries yet"
            description="Credit transactions and repayments appear chronologically here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Ref #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Debit</th>
                  <th className="px-4 py-3 text-right">Credit</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {entries.map((e) => (
                  <tr key={e.id}>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {formatDate(e.createdAt, true)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold">
                      {e.referenceNumber}
                    </td>
                    <td className="px-4 py-3 font-medium">{e.customerName}</td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          e.transactionType === "REPAYMENT"
                            ? "success"
                            : e.transactionType === "REVERSAL"
                              ? "warning"
                              : "info"
                        }
                      >
                        {e.transactionType.replace(/_/g, " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right text-amber-600 font-semibold">
                      {e.debitMinor > 0
                        ? formatMoney(e.debitMinor, organization.currency)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-600 font-semibold">
                      {e.creditMinor > 0
                        ? formatMoney(e.creditMinor, organization.currency)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      {formatMoney(e.newBalanceMinor, organization.currency)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {isAdmin && e.transactionType !== "REVERSAL" && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setReverseTarget(e);
                            setReverseReason("");
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Reverse
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Repayment Modal */}
      <Modal
        open={Boolean(repayTarget)}
        onClose={() => setRepayTarget(null)}
        title={`Record Credit Repayment — ${repayTarget?.fullName || ""}`}
        description="Collections reduce customer receivables without inflating sales revenue."
        size="md"
      >
        {repayTarget && (
          <form onSubmit={submitRepayment} className="space-y-4">
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 flex justify-between text-xs">
              <span className="text-[var(--text-muted)]">Current Outstanding Balance</span>
              <span className="font-extrabold text-amber-600">
                {formatMoney(
                  repayTarget.outstandingCreditMinor,
                  organization.currency
                )}
              </span>
            </div>
            <FormField label={`Amount Received (${organization.currency})`} required>
              <Input
                type="number"
                step="0.01"
                min={0.01}
                max={repayTarget.outstandingCreditMinor / 100}
                required
                value={repayAmount}
                onChange={(e) => setRepayAmount(e.target.value)}
              />
            </FormField>
            <FormField label="Payment Method">
              <Select
                value={repayMethod}
                onChange={(e) =>
                  setRepayMethod(e.target.value as "CASH" | "CARD" | "OTHER")
                }
              >
                <option value="CASH">Cash</option>
                <option value="CARD">Card</option>
                <option value="OTHER">Other</option>
              </Select>
            </FormField>
            <FormField label="Notes (Optional)">
              <Textarea
                rows={2}
                value={repayNotes}
                onChange={(e) => setRepayNotes(e.target.value)}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRepayTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={submitting}>
                Record Collection & Print Receipt
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Reversal Modal */}
      <Modal
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        title={`Post Reversal for ${reverseTarget?.referenceNumber || ""}`}
        description="Creates an immutable offsetting ledger entry while preserving audit history."
        size="sm"
      >
        <form onSubmit={submitReversal} className="space-y-4">
          <FormField label="Reversal Reason" required>
            <Textarea
              required
              rows={3}
              placeholder="Explain why this entry is being reversed..."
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
    </div>
  );
}
