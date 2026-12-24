"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  Download,
  Edit3,
  Eye,
  Plus,
  Printer,
  Search,
  UserCheck,
  Users,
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
import { CUSTOMER_TYPE_LABELS, type CustomerType } from "@/types";

interface CustomerRow {
  id: string;
  customerCode: string;
  fullName: string;
  phone: string;
  email: string;
  address: string;
  identificationNumber: string;
  customerType: CustomerType;
  creditLimitMinor: number;
  outstandingCreditMinor: number;
  notes: string;
  status: "ACTIVE" | "INACTIVE";
  createdAt: string;
}

interface CustomerSummary {
  totalCustomers: number;
  activeCustomers: number;
  creditCustomers: number;
  totalOutstandingCreditMinor: number;
  activeInstallmentPlans: number;
  upcomingInstallmentCount: number;
}

const EMPTY_FORM = {
  customerCode: "",
  fullName: "",
  phone: "",
  email: "",
  address: "",
  identificationNumber: "",
  customerType: "INDIVIDUAL" as CustomerType,
  creditLimit: "0",
  openingBalance: "0",
  notes: "",
  status: "ACTIVE" as "ACTIVE" | "INACTIVE",
};

export default function CustomersPage() {
  const { organization, user } = useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [summary, setSummary] = useState<CustomerSummary | null>(null);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: "20",
      });
      if (search.trim()) qs.set("search", search.trim());
      if (typeFilter !== "ALL") qs.set("type", typeFilter);
      if (statusFilter !== "ALL") qs.set("status", statusFilter);

      const res = await fetch(`/api/workspace/customers?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load customers");
      setSummary(json.summary);
      setCustomers(json.customers || []);
      setTotalPages(json.pagination?.totalPages || 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load customers");
    } finally {
      setLoading(false);
    }
  }, [page, search, typeFilter, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      customerCode: `CUST-${String(Math.floor(1000 + Math.random() * 9000))}`,
    });
    setModalOpen(true);
  }

  function openEdit(c: CustomerRow) {
    setEditing(c);
    setForm({
      customerCode: c.customerCode,
      fullName: c.fullName,
      phone: c.phone,
      email: c.email || "",
      address: c.address || "",
      identificationNumber: c.identificationNumber || "",
      customerType: c.customerType,
      creditLimit: String(c.creditLimitMinor / 100),
      openingBalance: "0",
      notes: c.notes || "",
      status: c.status,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        customerCode: form.customerCode.trim(),
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        identificationNumber: form.identificationNumber.trim(),
        customerType: form.customerType,
        creditLimit: Number(form.creditLimit) || 0,
        openingBalance: editing ? 0 : Number(form.openingBalance) || 0,
        notes: form.notes.trim(),
        status: form.status,
      };
      const url = editing
        ? `/api/workspace/customers/${editing.id}`
        : "/api/workspace/customers";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save customer");

      if (json.warning) {
        toast.warning(json.warning);
      }
      toast.success(editing ? "Customer updated." : "Customer created.");
      setModalOpen(false);
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(c: CustomerRow) {
    const nextStatus = c.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const res = await fetch(`/api/workspace/customers/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      toast.success(`Customer marked ${nextStatus.toLowerCase()}.`);
      loadData();
    } else {
      const j = await res.json();
      toast.error(j.error || "Failed to update status");
    }
  }

  function handleExportCsv() {
    downloadExcelCsv(
      `ozorko-customers-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Customer ID",
        "Full Name",
        "Type",
        "Phone",
        "Email",
        "Credit Limit",
        "Outstanding Credit",
        "Status",
        "Created",
      ],
      customers.map((c) => [
        c.customerCode,
        c.fullName,
        CUSTOMER_TYPE_LABELS[c.customerType],
        c.phone,
        c.email,
        (c.creditLimitMinor / 100).toFixed(2),
        (c.outstandingCreditMinor / 100).toFixed(2),
        c.status,
        formatDate(c.createdAt),
      ])
    );
  }

  function handlePrintReport() {
    const rows = customers
      .map(
        (c) => `<tr>
          <td>${c.customerCode}</td>
          <td><strong>${c.fullName}</strong></td>
          <td>${CUSTOMER_TYPE_LABELS[c.customerType]}</td>
          <td>${c.phone}</td>
          <td class="right">${formatMoney(c.creditLimitMinor, organization.currency)}</td>
          <td class="right">${formatMoney(c.outstandingCreditMinor, organization.currency)}</td>
          <td><span class="badge">${c.status}</span></td>
        </tr>`
      )
      .join("");
    openPrintableHtmlDocument(
      `${organization.name} — Customer Directory`,
      `<h1>${organization.name} — Customer Directory</h1>
      <div class="meta">Generated on ${formatDate(new Date(), true)} • Total shown: ${customers.length}</div>
      <table>
        <thead><tr><th>ID</th><th>Name</th><th>Type</th><th>Phone</th><th class="right">Credit Limit</th><th class="right">Outstanding</th><th>Status</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`
    );
  }

  if (loading && !summary) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Manage customer profiles, credit limits, purchase history, and receivable balances."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" />
              Excel CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handlePrintReport}>
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Customer
            </Button>
          </div>
        }
      />

      {/* KPI Row */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <Card className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Total Customers</span>
              <Users className="h-4 w-4 text-[var(--brand-text)]" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[var(--text-primary)]">
              {summary.totalCustomers}
            </p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Active</span>
              <UserCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[var(--text-primary)]">
              {summary.activeCustomers}
            </p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Credit Accounts</span>
              <Wallet className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[var(--text-primary)]">
              {summary.creditCustomers}
            </p>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--text-muted)]">Outstanding Credit</div>
            <p className="mt-2 text-lg font-extrabold text-amber-600 truncate">
              {formatMoney(
                summary.totalOutstandingCreditMinor,
                organization.currency
              )}
            </p>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-[var(--text-muted)]">Active EMI Plans</div>
            <p className="mt-2 text-2xl font-extrabold text-[var(--brand-text)]">
              {summary.activeInstallmentPlans}
            </p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Upcoming EMIs</span>
              <CalendarClock className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-[var(--text-primary)]">
              {summary.upcomingInstallmentCount}
            </p>
          </Card>
        </div>
      )}

      {/* Search & Filters */}
      <Card className="p-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search by name, phone, or customer ID..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="pl-9"
            />
          </div>
          <Select
            aria-label="Filter by customer type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="w-full md:w-44"
          >
            <option value="ALL">All Types</option>
            {Object.entries(CUSTOMER_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="w-full md:w-40"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </Select>
        </div>
      </Card>

      {/* Customer Table */}
      <Card className="overflow-hidden">
        {customers.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No customers found"
            description="Add your first customer to track purchases, credit accounts, and installment plans."
            action={
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add Customer
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Contact</th>
                  <th className="px-4 py-3 font-semibold text-right">Credit Limit</th>
                  <th className="px-4 py-3 font-semibold text-right">Outstanding</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {customers.map((c) => (
                  <tr
                    key={c.id}
                    className="hover:bg-[var(--bg-subtle)]/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/workspace/customers/${c.id}`}
                        className="font-bold text-[var(--text-primary)] hover:text-[var(--brand-text)]"
                      >
                        {c.fullName}
                      </Link>
                      <p className="text-xs font-mono text-[var(--text-muted)]">
                        {c.customerCode}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="neutral">
                        {CUSTOMER_TYPE_LABELS[c.customerType]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-[var(--text-primary)]">{c.phone}</p>
                      {c.email && (
                        <p className="text-[var(--text-muted)]">{c.email}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-medium">
                      {c.creditLimitMinor > 0
                        ? formatMoney(c.creditLimitMinor, organization.currency)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      <span
                        className={
                          c.outstandingCreditMinor > 0
                            ? "text-amber-600"
                            : "text-[var(--text-muted)]"
                        }
                      >
                        {formatMoney(
                          c.outstandingCreditMinor,
                          organization.currency
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={c.status === "ACTIVE" ? "success" : "neutral"}
                      >
                        {c.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link href={`/workspace/customers/${c.id}`}>
                          <Button variant="ghost" size="sm">
                            <Eye className="h-3.5 w-3.5" />
                            Profile
                          </Button>
                        </Link>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(c)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleStatus(c)}
                        >
                          {c.status === "ACTIVE" ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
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

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Customer" : "Add Customer"}
        description="Maintain unique customer IDs and credit limits for POS credit and EMI sales."
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Customer ID" required>
              <Input
                required
                value={form.customerCode}
                onChange={(e) =>
                  setForm({ ...form, customerCode: e.target.value })
                }
              />
            </FormField>
            <FormField label="Full Name" required>
              <Input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </FormField>
            <FormField label="Phone Number" required>
              <Input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </FormField>
            <FormField label="Customer Type">
              <Select
                value={form.customerType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    customerType: e.target.value as CustomerType,
                  })
                }
              >
                {Object.entries(CUSTOMER_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Email (Optional)">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </FormField>
            <FormField label="National ID / Tax Ref (Optional)">
              <Input
                value={form.identificationNumber}
                onChange={(e) =>
                  setForm({ ...form, identificationNumber: e.target.value })
                }
              />
            </FormField>
            <FormField
              label={`Credit Limit (${organization.currency})`}
              hint={
                isAdmin
                  ? "Set 0 for no predefined cap or specify maximum receivable limit."
                  : "Only organization admins can configure credit limits."
              }
            >
              <Input
                type="number"
                min={0}
                disabled={!isAdmin}
                value={form.creditLimit}
                onChange={(e) =>
                  setForm({ ...form, creditLimit: e.target.value })
                }
              />
            </FormField>
            {!editing && (
              <FormField
                label={`Opening Balance (${organization.currency})`}
                hint="Optional existing credit owed at onboarding."
              >
                <Input
                  type="number"
                  min={0}
                  disabled={!isAdmin}
                  value={form.openingBalance}
                  onChange={(e) =>
                    setForm({ ...form, openingBalance: e.target.value })
                  }
                />
              </FormField>
            )}
          </div>

          <FormField label="Address">
            <Input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </FormField>
          <FormField label="Notes">
            <Textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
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
              {editing ? "Save Changes" : "Create Customer"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
