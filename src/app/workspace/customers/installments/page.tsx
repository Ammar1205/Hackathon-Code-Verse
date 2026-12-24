"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Download,
  Eye,
  Printer,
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

interface ScheduleItem {
  installmentNumber: number;
  dueDate: string;
  amountDueMinor: number;
  amountPaidMinor: number;
  remainingMinor: number;
  status: string;
  paidAt: string | null;
}

interface InstallmentPlanRow {
  id: string;
  planNumber: string;
  customerId: string;
  customerName: string;
  orderNumber: string;
  branchName: string;
  productSummary: string;
  totalSaleMinor: number;
  downPaymentMinor: number;
  financedMinor: number;
  numberOfInstallments: number;
  frequency: string;
  firstDueDate: string;
  amountPaidMinor: number;
  outstandingMinor: number;
  status: string;
  notes: string;
  schedule: ScheduleItem[];
  createdAt: string;
}

function makeKey() {
  return `instp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function InstallmentsPage() {
  const { organization, selectedBranchId } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [summary, setSummary] = useState({
    activePlans: 0,
    completedPlans: 0,
    overduePlans: 0,
    totalOutstandingMinor: 0,
    upcomingCount: 0,
  });
  const [plans, setPlans] = useState<InstallmentPlanRow[]>([]);
  const [detailPlan, setDetailPlan] = useState<InstallmentPlanRow | null>(null);

  // Payment Modal
  const [payPlan, setPayPlan] = useState<InstallmentPlanRow | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"CASH" | "CARD" | "OTHER">("CASH");
  const [payNotes, setPayNotes] = useState("");
  const [payKey, setPayKey] = useState(makeKey);
  const [submitting, setSubmitting] = useState(false);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedBranchId && selectedBranchId !== "ALL") {
        qs.set("branchId", selectedBranchId);
      }
      if (statusFilter !== "ALL") qs.set("status", statusFilter);

      const res = await fetch(`/api/workspace/customers/installments?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load installments");
      setSummary(json.summary);
      setPlans(json.plans || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load plans");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, statusFilter]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  function openPayModal(plan: InstallmentPlanRow) {
    const nextUnpaid = plan.schedule.find((s) => s.remainingMinor > 0);
    setPayPlan(plan);
    setPayAmount(
      String((nextUnpaid?.remainingMinor ?? plan.outstandingMinor) / 100)
    );
    setPayMethod("CASH");
    setPayNotes("");
    setPayKey(makeKey());
  }

  async function submitInstallmentPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payPlan) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/workspace/customers/installments/${payPlan.id}/payments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: Number(payAmount),
            paymentMethod: payMethod,
            branchId: selectedBranchId !== "ALL" ? selectedBranchId : undefined,
            idempotencyKey: payKey,
            notes: payNotes.trim(),
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Payment failed");

      toast.success(`Installment payment ${json.payment.receiptNumber} recorded.`);
      openPrintableHtmlDocument(
        `Installment Receipt — ${json.payment.receiptNumber}`,
        `<h1>${organization.name} — Installment Payment Receipt</h1>
        <div class="meta">Receipt #: <strong>${json.payment.receiptNumber}</strong> • Plan #: <strong>${payPlan.planNumber}</strong> • Date: ${formatDate(json.payment.paidAt, true)}</div>
        <table><tbody>
          <tr><th>Customer</th><td>${payPlan.customerName}</td></tr>
          <tr><th>Products</th><td>${payPlan.productSummary}</td></tr>
          <tr><th>Amount Paid</th><td><strong>${formatMoney(json.payment.amountMinor, organization.currency)}</strong></td></tr>
          <tr><th>Payment Method</th><td>${json.payment.paymentMethod}</td></tr>
          <tr><th>Remaining Plan Balance</th><td><strong>${formatMoney(json.planOutstandingMinor, organization.currency)}</strong></td></tr>
        </tbody></table>`
      );
      setPayPlan(null);
      setDetailPlan(null);
      loadPlans();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setSubmitting(false);
    }
  }

  function exportCsv() {
    downloadExcelCsv(
      `ozorko-installments-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Plan #",
        "Customer",
        "Order #",
        "Products",
        "Total Sale",
        "Down Payment",
        "Paid",
        "Outstanding",
        "Frequency",
        "Status",
      ],
      plans.map((p) => [
        p.planNumber,
        p.customerName,
        p.orderNumber,
        p.productSummary,
        (p.totalSaleMinor / 100).toFixed(2),
        (p.downPaymentMinor / 100).toFixed(2),
        (p.amountPaidMinor / 100).toFixed(2),
        (p.outstandingMinor / 100).toFixed(2),
        p.frequency,
        p.status,
      ])
    );
  }

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Installment (EMI) Plans"
        description="Manage customer installment schedules, upcoming dues, overdue alerts, and partial or full collections."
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
                  `${organization.name} — Installment Plans`,
                  `<h1>${organization.name} — Installment Plans Report</h1>
                  <div class="meta">Generated ${formatDate(new Date(), true)} • Outstanding: ${formatMoney(summary.totalOutstandingMinor, organization.currency)}</div>
                  <table><thead><tr><th>Plan #</th><th>Customer</th><th>Products</th><th class="right">Total</th><th class="right">Paid</th><th class="right">Remaining</th><th>Status</th></tr></thead>
                  <tbody>${plans
                    .map(
                      (p) =>
                        `<tr><td>${p.planNumber}</td><td>${p.customerName}</td><td>${p.productSummary}</td><td class="right">${formatMoney(p.totalSaleMinor, organization.currency)}</td><td class="right">${formatMoney(p.amountPaidMinor, organization.currency)}</td><td class="right"><strong>${formatMoney(p.outstandingMinor, organization.currency)}</strong></td><td>${p.status}</td></tr>`
                    )
                    .join("")}</tbody></table>`
                )
              }
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </Button>
            <Link href="/workspace/pos">
              <Button size="sm">Create EMI Sale in POS</Button>
            </Link>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Active Plans</span>
            <CalendarClock className="h-4 w-4 text-[var(--brand-text)]" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold">{summary.activePlans}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-600">
            {summary.completedPlans}
          </p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Overdue Plans</span>
            <AlertTriangle className="h-4 w-4 text-red-500" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-red-600">
            {summary.overduePlans}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Upcoming (14d)</p>
          <p className="mt-1.5 text-2xl font-extrabold text-blue-600">
            {summary.upcomingCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Total Remaining</p>
          <p className="mt-1.5 text-lg font-extrabold text-amber-600">
            {formatMoney(summary.totalOutstandingMinor, organization.currency)}
          </p>
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-2">
        {(["ALL", "ACTIVE", "OVERDUE", "COMPLETED"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              statusFilter === s
                ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            {s === "ALL" ? "All Plans" : s}
          </button>
        ))}
      </div>

      {/* Plans Table */}
      <Card className="overflow-hidden">
        {plans.length === 0 ? (
          <EmptyState
            icon={<CalendarClock className="h-5 w-5" />}
            title="No installment plans found"
            description="Create an EMI sale from the POS Terminal to generate an automatic installment schedule."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Plan #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {plans.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <p className="font-mono font-bold text-xs">{p.planNumber}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {p.numberOfInstallments} × {p.frequency}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/workspace/customers/${p.customerId}`}
                        className="font-semibold hover:text-[var(--brand-text)]"
                      >
                        {p.customerName}
                      </Link>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Order {p.orderNumber}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs max-w-[220px] truncate">
                      {p.productSummary}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {formatMoney(p.totalSaleMinor, organization.currency)}
                    </td>
                    <td className="px-4 py-3 text-right text-emerald-600 font-semibold">
                      {formatMoney(p.amountPaidMinor, organization.currency)}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold">
                      {formatMoney(p.outstandingMinor, organization.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          p.status === "COMPLETED"
                            ? "success"
                            : p.status === "OVERDUE"
                              ? "danger"
                              : "info"
                        }
                      >
                        {p.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setDetailPlan(p)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Schedule
                        </Button>
                        {p.outstandingMinor > 0 && (
                          <Button size="sm" onClick={() => openPayModal(p)}>
                            <Banknote className="h-3.5 w-3.5" />
                            Pay
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Schedule Detail Modal */}
      <Modal
        open={Boolean(detailPlan)}
        onClose={() => setDetailPlan(null)}
        title={`Installment Schedule — ${detailPlan?.planNumber || ""}`}
        description={
          detailPlan
            ? `${detailPlan.customerName} • ${detailPlan.productSummary}`
            : ""
        }
        size="lg"
      >
        {detailPlan && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 text-xs">
              <div>
                <span className="text-[var(--text-muted)]">Total Sale</span>
                <p className="font-bold">
                  {formatMoney(detailPlan.totalSaleMinor, organization.currency)}
                </p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Down Payment</span>
                <p className="font-bold">
                  {formatMoney(detailPlan.downPaymentMinor, organization.currency)}
                </p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Collected</span>
                <p className="font-bold text-emerald-600">
                  {formatMoney(detailPlan.amountPaidMinor, organization.currency)}
                </p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Remaining</span>
                <p className="font-bold text-amber-600">
                  {formatMoney(detailPlan.outstandingMinor, organization.currency)}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[var(--border-default)]">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[var(--bg-subtle)] text-left text-[var(--text-muted)] uppercase">
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Due Date</th>
                    <th className="px-3 py-2 text-right">Due</th>
                    <th className="px-3 py-2 text-right">Paid</th>
                    <th className="px-3 py-2 text-right">Remaining</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {detailPlan.schedule.map((s) => (
                    <tr key={s.installmentNumber}>
                      <td className="px-3 py-2 font-bold">#{s.installmentNumber}</td>
                      <td className="px-3 py-2">{formatDate(s.dueDate)}</td>
                      <td className="px-3 py-2 text-right">
                        {formatMoney(s.amountDueMinor, organization.currency)}
                      </td>
                      <td className="px-3 py-2 text-right text-emerald-600 font-semibold">
                        {formatMoney(s.amountPaidMinor, organization.currency)}
                      </td>
                      <td className="px-3 py-2 text-right font-bold">
                        {formatMoney(s.remainingMinor, organization.currency)}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={
                            s.status === "PAID"
                              ? "success"
                              : s.status === "OVERDUE"
                                ? "danger"
                                : s.status === "PARTIALLY_PAID"
                                  ? "warning"
                                  : "neutral"
                          }
                        >
                          {s.status.replace(/_/g, " ")}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDetailPlan(null)}>
                Close
              </Button>
              {detailPlan.outstandingMinor > 0 && (
                <Button onClick={() => openPayModal(detailPlan)}>
                  Record Installment Payment
                </Button>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payPlan)}
        onClose={() => setPayPlan(null)}
        title={`Record Payment — ${payPlan?.planNumber || ""}`}
        description="Supports exact scheduled payments or partial payments allocated chronologically."
        size="md"
      >
        {payPlan && (
          <form onSubmit={submitInstallmentPayment} className="space-y-4">
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 flex justify-between text-xs">
              <span className="text-[var(--text-muted)]">Remaining Plan Balance</span>
              <span className="font-extrabold text-amber-600">
                {formatMoney(payPlan.outstandingMinor, organization.currency)}
              </span>
            </div>
            <FormField label={`Amount Received (${organization.currency})`} required>
              <Input
                type="number"
                step="0.01"
                min={0.01}
                max={payPlan.outstandingMinor / 100}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </FormField>
            <FormField label="Payment Method">
              <Select
                value={payMethod}
                onChange={(e) =>
                  setPayMethod(e.target.value as "CASH" | "CARD" | "OTHER")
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
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPayPlan(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={submitting}>
                Confirm Payment & Print Receipt
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
