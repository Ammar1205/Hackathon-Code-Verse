"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Banknote,
  Download,
  FileText,
  Plus,
  Printer,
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

interface SalaryEmployeeOption {
  id: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  branchName: string;
  basicSalaryMinor: number;
  approvedOvertimeHours: number;
  hasRecordForPeriod: boolean;
}

interface SalaryRecordRow {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  designation: string;
  branchName: string;
  salaryPeriod: string;
  basicSalaryMinor: number;
  allowancesMinor: number;
  overtimeAmountMinor: number;
  approvedOvertimeHours: number;
  deductionsMinor: number;
  netPayableMinor: number;
  amountPaidMinor: number;
  remainingMinor: number;
  status: "PENDING" | "PARTIALLY_PAID" | "PAID";
  notes: string;
}

interface SalaryPaymentRow {
  id: string;
  receiptNumber: string;
  employeeName: string;
  salaryPeriod: string;
  branchName: string;
  amountMinor: number;
  paymentMethod: string;
  paymentReference: string;
  paidAt: string;
  recordedByName: string;
}

function makeKey() {
  return `salp-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function PayrollPage() {
  const { organization, user, selectedBranchId } = useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [tab, setTab] = useState<"salaries" | "history">("salaries");
  const [summary, setSummary] = useState({
    totalRecords: 0,
    totalNetMinor: 0,
    totalPaidMinor: 0,
    totalRemainingMinor: 0,
    unpaidCount: 0,
  });
  const [employees, setEmployees] = useState<SalaryEmployeeOption[]>([]);
  const [records, setRecords] = useState<SalaryRecordRow[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<SalaryPaymentRow[]>([]);

  // Generate / Edit Salary Record Modal
  const [genOpen, setGenOpen] = useState(false);
  const [genForm, setGenForm] = useState({
    employeeId: "",
    basicSalary: "0",
    allowances: "0",
    overtimeAmount: "0",
    deductions: "0",
    notes: "",
  });

  // Record Payment Modal
  const [payTarget, setPayTarget] = useState<SalaryRecordRow | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"CASH" | "CARD" | "BANK_TRANSFER" | "OTHER">("CASH");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payKey, setPayKey] = useState(makeKey);
  const [saving, setSaving] = useState(false);

  const loadPayroll = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ period });
      if (selectedBranchId && selectedBranchId !== "ALL") {
        qs.set("branchId", selectedBranchId);
      }
      const res = await fetch(`/api/workspace/hr/payroll?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load payroll");
      setSummary(json.summary);
      setEmployees(json.employees || []);
      setRecords(json.records || []);
      setPaymentHistory(json.paymentHistory || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load payroll");
    } finally {
      setLoading(false);
    }
  }, [isAdmin, period, selectedBranchId]);

  useEffect(() => {
    loadPayroll();
  }, [loadPayroll]);

  if (!isAdmin) {
    return (
      <EmptyState
        icon={<Wallet className="h-5 w-5" />}
        title="Administrator access required"
        description="Salary records and payroll disbursements are restricted to organization administrators."
      />
    );
  }

  function openGenerateModal(emp?: SalaryEmployeeOption) {
    const target = emp || employees.find((e) => !e.hasRecordForPeriod) || employees[0];
    setGenForm({
      employeeId: target?.id || "",
      basicSalary: String((target?.basicSalaryMinor ?? 0) / 100),
      allowances: "0",
      overtimeAmount: "0",
      deductions: "0",
      notes: "",
    });
    setGenOpen(true);
  }

  function openEditRecord(r: SalaryRecordRow) {
    setGenForm({
      employeeId: r.employeeId,
      basicSalary: String(r.basicSalaryMinor / 100),
      allowances: String(r.allowancesMinor / 100),
      overtimeAmount: String(r.overtimeAmountMinor / 100),
      deductions: String(r.deductionsMinor / 100),
      notes: r.notes || "",
    });
    setGenOpen(true);
  }

  async function submitSalaryRecord(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/workspace/hr/payroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: genForm.employeeId,
          salaryPeriod: period,
          basicSalary: Number(genForm.basicSalary) || 0,
          allowances: Number(genForm.allowances) || 0,
          overtimeAmount: Number(genForm.overtimeAmount) || 0,
          deductions: Number(genForm.deductions) || 0,
          notes: genForm.notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save salary record");
      toast.success(
        json.updated ? "Salary breakdown updated." : "Salary record generated."
      );
      setGenOpen(false);
      loadPayroll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save salary");
    } finally {
      setSaving(false);
    }
  }

  function openPayModal(r: SalaryRecordRow) {
    setPayTarget(r);
    setPayAmount(String(r.remainingMinor / 100));
    setPayMethod("CASH");
    setPayRef("");
    setPayNotes("");
    setPayKey(makeKey());
  }

  async function submitPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payTarget) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/workspace/hr/payroll/${payTarget.id}/payments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount: Number(payAmount),
            paymentMethod: payMethod,
            paymentReference: payRef.trim(),
            idempotencyKey: payKey,
            notes: payNotes.trim(),
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Payment failed");
      toast.success(`Salary payment ${json.payment.receiptNumber} recorded.`);
      setPayTarget(null);
      loadPayroll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setSaving(false);
    }
  }

  function printSalarySlip(r: SalaryRecordRow) {
    openPrintableHtmlDocument(
      `Salary Slip — ${r.employeeName} (${r.salaryPeriod})`,
      `<h1>${organization.name} — Salary Slip</h1>
      <div class="meta">
        Employee: <strong>${r.employeeName}</strong> (${r.employeeCode}) • ${r.designation} • ${r.branchName}<br/>
        Salary Period: <strong>${r.salaryPeriod}</strong> • Generated: ${formatDate(new Date(), true)}
      </div>
      <table><tbody>
        <tr><th>Basic Salary</th><td class="right">${formatMoney(r.basicSalaryMinor, organization.currency)}</td></tr>
        <tr><th>Allowances</th><td class="right">${formatMoney(r.allowancesMinor, organization.currency)}</td></tr>
        <tr><th>Approved Overtime Pay (${r.approvedOvertimeHours}h approved)</th><td class="right">${formatMoney(r.overtimeAmountMinor, organization.currency)}</td></tr>
        <tr><th>Authorized Deductions</th><td class="right">-${formatMoney(r.deductionsMinor, organization.currency)}</td></tr>
        <tr><th>Net Payable Salary</th><td class="right"><strong>${formatMoney(r.netPayableMinor, organization.currency)}</strong></td></tr>
        <tr><th>Amount Paid</th><td class="right">${formatMoney(r.amountPaidMinor, organization.currency)}</td></tr>
        <tr><th>Remaining Balance</th><td class="right"><strong>${formatMoney(r.remainingMinor, organization.currency)}</strong></td></tr>
      </tbody></table>`
    );
  }

  function exportCsv() {
    downloadExcelCsv(
      `ozorko-payroll-${period}.csv`,
      ["Period", "Employee ID", "Name", "Basic", "Allowances", "Overtime", "Deductions", "Net Payable", "Paid", "Remaining", "Status"],
      records.map((r) => [
        r.salaryPeriod,
        r.employeeCode,
        r.employeeName,
        (r.basicSalaryMinor / 100).toFixed(2),
        (r.allowancesMinor / 100).toFixed(2),
        (r.overtimeAmountMinor / 100).toFixed(2),
        (r.deductionsMinor / 100).toFixed(2),
        (r.netPayableMinor / 100).toFixed(2),
        (r.amountPaidMinor / 100).toFixed(2),
        (r.remainingMinor / 100).toFixed(2),
        r.status,
      ])
    );
  }

  if (loading && records.length === 0 && employees.length === 0) {
    return <PageSkeleton />;
  }

  const selectedGenEmp = employees.find((e) => e.id === genForm.employeeId);
  const previewNet = Math.max(
    0,
    (Number(genForm.basicSalary) || 0) +
      (Number(genForm.allowances) || 0) +
      (Number(genForm.overtimeAmount) || 0) -
      (Number(genForm.deductions) || 0)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Salary Payments & Payroll History"
        description="Prepare explicit monthly salary breakdowns, record partial or full salary disbursements, and print salary slips."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              type="month"
              aria-label="Salary period"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="w-40"
            />
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="h-3.5 w-3.5" />
              Excel CSV
            </Button>
            <Button size="sm" onClick={() => openGenerateModal()}>
              <Plus className="h-4 w-4" />
              Prepare Salary
            </Button>
          </div>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Net Payable ({period})</p>
          <p className="mt-1.5 text-xl font-extrabold">
            {formatMoney(summary.totalNetMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Disbursed</p>
          <p className="mt-1.5 text-xl font-extrabold text-emerald-600">
            {formatMoney(summary.totalPaidMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Remaining Unpaid</p>
          <p className="mt-1.5 text-xl font-extrabold text-amber-600">
            {formatMoney(summary.totalRemainingMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Unpaid Employees</p>
          <p className="mt-1.5 text-2xl font-extrabold">{summary.unpaidCount}</p>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("salaries")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
            tab === "salaries"
              ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
              : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
          }`}
        >
          Salary Sheet ({records.length})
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
          Payroll Payment History ({paymentHistory.length})
        </button>
      </div>

      <Card className="overflow-hidden">
        {tab === "salaries" ? (
          records.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title={`No salary records for ${period}`}
              description="Click Prepare Salary to calculate explicit payable salaries for active employees."
              action={
                <Button size="sm" onClick={() => openGenerateModal()}>
                  <Plus className="h-4 w-4" />
                  Prepare Salary
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3 text-right">Basic</th>
                    <th className="px-4 py-3 text-right">Allow / OT</th>
                    <th className="px-4 py-3 text-right">Deductions</th>
                    <th className="px-4 py-3 text-right">Net Payable</th>
                    <th className="px-4 py-3 text-right">Remaining</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {records.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3">
                        <p className="font-bold">{r.employeeName}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {r.employeeCode} • {r.designation}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right text-xs">
                        {formatMoney(r.basicSalaryMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-emerald-600">
                        +
                        {formatMoney(
                          r.allowancesMinor + r.overtimeAmountMinor,
                          organization.currency
                        )}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-red-600">
                        -{formatMoney(r.deductionsMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold">
                        {formatMoney(r.netPayableMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3 text-right font-extrabold text-amber-600">
                        {formatMoney(r.remainingMinor, organization.currency)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            r.status === "PAID"
                              ? "success"
                              : r.status === "PARTIALLY_PAID"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {r.status.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => printSalarySlip(r)}
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Slip
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditRecord(r)}
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          {r.remainingMinor > 0 && (
                            <Button size="sm" onClick={() => openPayModal(r)}>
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
          )
        ) : paymentHistory.length === 0 ? (
          <EmptyState
            icon={<Wallet className="h-5 w-5" />}
            title="No salary disbursements yet"
            description="Recorded salary payments and partial payouts will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Receipt #</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Period</th>
                  <th className="px-4 py-3">Method / Ref</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {paymentHistory.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold">
                      {p.receiptNumber}
                    </td>
                    <td className="px-4 py-3 font-semibold">{p.employeeName}</td>
                    <td className="px-4 py-3 font-mono text-xs">{p.salaryPeriod}</td>
                    <td className="px-4 py-3 text-xs">
                      {p.paymentMethod.replace(/_/g, " ")}
                      {p.paymentReference ? ` • ${p.paymentReference}` : ""}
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

      {/* Prepare / Update Salary Record Modal */}
      <Modal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        title={`Salary Breakdown (${period})`}
        description="Enter explicit allowances, overtime amount, and authorized deductions. One record per employee per period prevents duplicate payouts."
        size="md"
      >
        <form onSubmit={submitSalaryRecord} className="space-y-4">
          <FormField label="Employee" required>
            <Select
              value={genForm.employeeId}
              onChange={(e) => {
                const chosen = employees.find((x) => x.id === e.target.value);
                setGenForm({
                  ...genForm,
                  employeeId: e.target.value,
                  basicSalary: String((chosen?.basicSalaryMinor ?? 0) / 100),
                });
              }}
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} ({e.employeeCode})
                  {e.hasRecordForPeriod ? " — Existing record" : ""}
                </option>
              ))}
            </Select>
          </FormField>

          {selectedGenEmp && selectedGenEmp.approvedOvertimeHours > 0 && (
            <div className="rounded-xl bg-[var(--brand-soft)]/50 border border-[var(--brand-border)] px-3 py-2 text-xs">
              Approved overtime for {period}:{" "}
              <strong>{selectedGenEmp.approvedOvertimeHours} hours</strong>. Enter the
              agreed overtime payout amount explicitly below.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormField label={`Basic Salary (${organization.currency})`}>
              <Input
                type="number"
                min={0}
                value={genForm.basicSalary}
                onChange={(e) =>
                  setGenForm({ ...genForm, basicSalary: e.target.value })
                }
              />
            </FormField>
            <FormField label={`Allowances (${organization.currency})`}>
              <Input
                type="number"
                min={0}
                value={genForm.allowances}
                onChange={(e) =>
                  setGenForm({ ...genForm, allowances: e.target.value })
                }
              />
            </FormField>
            <FormField label={`Overtime Amount (${organization.currency})`}>
              <Input
                type="number"
                min={0}
                value={genForm.overtimeAmount}
                onChange={(e) =>
                  setGenForm({ ...genForm, overtimeAmount: e.target.value })
                }
              />
            </FormField>
            <FormField label={`Deductions (${organization.currency})`}>
              <Input
                type="number"
                min={0}
                value={genForm.deductions}
                onChange={(e) =>
                  setGenForm({ ...genForm, deductions: e.target.value })
                }
              />
            </FormField>
          </div>

          <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 flex justify-between text-sm font-extrabold">
            <span>Calculated Net Payable</span>
            <span className="text-[var(--brand-text)]">
              {formatMoney(Math.round(previewNet * 100), organization.currency)}
            </span>
          </div>

          <FormField label="Notes (Optional)">
            <Textarea
              rows={2}
              value={genForm.notes}
              onChange={(e) => setGenForm({ ...genForm, notes: e.target.value })}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Salary Record
            </Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Disburse Salary — ${payTarget?.employeeName || ""}`}
        description="Internal payroll disbursement record (no external bank transfer integration)."
        size="md"
      >
        {payTarget && (
          <form onSubmit={submitPayment} className="space-y-4">
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 flex justify-between text-xs">
              <span className="text-[var(--text-muted)]">Remaining Payable</span>
              <span className="font-extrabold text-amber-600">
                {formatMoney(payTarget.remainingMinor, organization.currency)}
              </span>
            </div>
            <FormField label={`Amount to Pay (${organization.currency})`} required>
              <Input
                type="number"
                step="0.01"
                min={0.01}
                max={payTarget.remainingMinor / 100}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Payment Method">
                <Select
                  value={payMethod}
                  onChange={(e) =>
                    setPayMethod(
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
              <FormField label="Reference (Optional)">
                <Input
                  placeholder="Voucher / slip #"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                />
              </FormField>
            </div>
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
                onClick={() => setPayTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Confirm Payment
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
