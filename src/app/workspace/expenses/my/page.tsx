"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Receipt, Search, Upload } from "lucide-react";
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

interface ExpenseRow {
  id: string;
  expenseNumber: string;
  branchName: string;
  categoryName: string;
  title: string;
  description: string;
  amountMinor: number;
  paidAmountMinor: number;
  expenseDate: string;
  receiptUrl: string | null;
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED";
  approvedByName: string;
  approvalRemarks: string;
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "PAID";
}

export default function MyExpensesPage() {
  const { organization, selectedBranchId } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [summary, setSummary] = useState({
    totalExpensesMinor: 0,
    pendingApprovalsCount: 0,
    paidMinor: 0,
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    categoryId: "",
    amount: "",
    expenseDate: new Date().toISOString().slice(0, 10),
    description: "",
    receiptUrl: "" as string | null,
  });

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ scope: "MINE" });
      if (selectedBranchId && selectedBranchId !== "ALL") {
        qs.set("branchId", selectedBranchId);
      }
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter !== "ALL") qs.set("approvalStatus", statusFilter);

      const res = await fetch(`/api/workspace/expenses?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load expenses");
      setSummary(json.summary);
      setCategories(json.categories || []);
      setExpenses(json.expenses || []);
      if (json.categories?.[0]) {
        setForm((prev) =>
          prev.categoryId ? prev : { ...prev, categoryId: json.categories[0].id }
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load expenses");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, search, statusFilter]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  function handleReceiptUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      toast.error("Receipt image must be smaller than 1.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        receiptUrl: typeof reader.result === "string" ? reader.result : null,
      }));
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/workspace/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: selectedBranchId !== "ALL" ? selectedBranchId : undefined,
          title: form.title.trim(),
          categoryId: form.categoryId,
          amount: Number(form.amount),
          expenseDate: form.expenseDate,
          description: form.description.trim(),
          receiptUrl: form.receiptUrl || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not submit expense");
      toast.success(`Expense ${json.expense.expenseNumber} submitted for approval.`);
      setModalOpen(false);
      setForm({
        title: "",
        categoryId: categories[0]?.id || "",
        amount: "",
        expenseDate: new Date().toISOString().slice(0, 10),
        description: "",
        receiptUrl: null,
      });
      loadExpenses();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading && expenses.length === 0 && categories.length === 0) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Expenses"
        description="Submit operational expense claims with optional receipt uploads and track approval & reimbursement status."
        actions={
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Submit Expense
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">My Submitted Claims</p>
          <p className="mt-1.5 text-xl font-extrabold">
            {formatMoney(summary.totalExpensesMinor, organization.currency)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Pending Review</p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-600">
            {summary.pendingApprovalsCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Reimbursed / Paid</p>
          <p className="mt-1.5 text-xl font-extrabold text-emerald-600">
            {formatMoney(summary.paidMinor, organization.currency)}
          </p>
        </Card>
      </div>

      <Card className="p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search by expense #, title, or category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Filter approval status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full sm:w-44"
        >
          <option value="ALL">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </Select>
      </Card>

      <Card className="overflow-hidden">
        {expenses.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-5 w-5" />}
            title="No expense claims submitted yet"
            description="Submit an expense claim for supervisor approval."
            action={
              <Button size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Submit Expense
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Expense #</th>
                  <th className="px-4 py-3">Title & Category</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Approval</th>
                  <th className="px-4 py-3">Payment</th>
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
                      {e.approvalRemarks && (
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          Remark: {e.approvalRemarks}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">{formatDate(e.expenseDate)}</td>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Submit Expense Claim"
        description="Claims require admin approval before payment is disbursed."
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="Expense Title" required>
            <Input
              required
              placeholder="e.g. Delivery Fuel Refill, Kitchen Gas Cylinder"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Category" required>
              <Select
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label={`Amount (${organization.currency})`} required>
              <Input
                type="number"
                step="0.01"
                min={1}
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </FormField>
          </div>
          <FormField label="Expense Date">
            <Input
              type="date"
              value={form.expenseDate}
              onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
            />
          </FormField>
          <FormField label="Description / Reason">
            <Textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </FormField>
          <FormField label="Receipt Image (Optional, up to 1.5 MB)">
            <label className="flex items-center gap-2 rounded-xl border border-dashed border-[var(--border-default)] p-3 text-xs cursor-pointer hover:border-[var(--brand-primary)]">
              <Upload className="h-4 w-4 text-[var(--brand-text)]" />
              <span>
                {form.receiptUrl ? "Receipt attached (click to replace)" : "Upload receipt photo"}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleReceiptUpload}
                className="hidden"
              />
            </label>
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Submit for Approval
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
