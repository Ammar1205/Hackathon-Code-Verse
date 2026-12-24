"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Pencil, Plus, Search, Trash2, Truck } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney } from "@/lib/money";

interface VendorRow {
  id: string;
  name: string;
  companyName: string;
  phone: string;
  email: string;
  address: string;
  contactPerson: string;
  notes: string;
  outstandingBalanceMinor: number;
  totalPurchaseMinor: number;
  receiptsCount: number;
  status: "ACTIVE" | "INACTIVE";
}

export default function VendorsPage() {
  const { organization, modulePermissions } = useWorkspace();
  const perms = modulePermissions.vendors;

  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VendorRow | null>(null);
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<VendorRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadVendors = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
      const res = await fetch(`/api/workspace/inventory/vendors${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load vendors");
      setVendors(json.vendors || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load vendors");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const t = setTimeout(loadVendors, 160);
    return () => clearTimeout(t);
  }, [loadVendors]);

  function openCreate() {
    setEditing(null);
    setName("");
    setCompanyName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setContactPerson("");
    setNotes("");
    setStatus("ACTIVE");
    setModalOpen(true);
  }

  function openEdit(v: VendorRow) {
    setEditing(v);
    setName(v.name);
    setCompanyName(v.companyName);
    setPhone(v.phone);
    setEmail(v.email);
    setAddress(v.address);
    setContactPerson(v.contactPerson);
    setNotes(v.notes);
    setStatus(v.status);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/workspace/inventory/vendors/${editing.id}`
        : "/api/workspace/inventory/vendors";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          companyName: companyName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
          contactPerson: contactPerson.trim(),
          notes: notes.trim(),
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");

      toast.success(editing ? "Vendor updated." : "Vendor added.");
      setModalOpen(false);
      loadVendors();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save vendor");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/workspace/inventory/vendors/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      toast.success(`Vendor "${deleteTarget.name}" removed.`);
      setDeleteTarget(null);
      loadVendors();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendors & Procurement"
        description="Manage suppliers, purchase receipts, stock-in confirmations, and vendor balances."
        actions={
          perms?.canCreate && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Vendor
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search vendors by name, company, or phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm"
            />
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadVendors} />
      ) : vendors.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-5 w-5" />}
          title="No vendors added yet"
          description="Add suppliers to record purchase receipts and track incoming stock."
          action={
            perms?.canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add First Vendor
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {vendors.map((v) => (
            <Card key={v.id} className="flex flex-col justify-between">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/workspace/inventory/vendors/${v.id}`}
                      className="text-base font-bold text-[var(--text-primary)] hover:text-[var(--brand-text)] truncate block"
                    >
                      {v.name}
                    </Link>
                    <p className="text-xs text-[var(--text-muted)] truncate">
                      {v.companyName || v.contactPerson || "Supplier"}
                    </p>
                  </div>
                  <StatusBadge status={v.status} />
                </div>

                <div className="text-xs text-[var(--text-secondary)] space-y-1">
                  <p>Phone: {v.phone}</p>
                  <p>Contact: {v.contactPerson || "—"}</p>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--bg-canvas)] p-3 border border-[var(--border-subtle)] text-xs">
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-[var(--text-muted)]">
                      Total Purchases
                    </p>
                    <p className="font-bold text-[var(--text-primary)] mt-0.5">
                      {formatMoney(v.totalPurchaseMinor, organization.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-[var(--text-muted)]">
                      Outstanding
                    </p>
                    <p
                      className={`font-bold mt-0.5 ${
                        v.outstandingBalanceMinor > 0
                          ? "text-amber-600"
                          : "text-[var(--text-primary)]"
                      }`}
                    >
                      {formatMoney(
                        v.outstandingBalanceMinor,
                        organization.currency
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                  <Badge>{v.receiptsCount} receipts</Badge>
                  <div className="flex items-center gap-1.5">
                    {perms?.canEdit && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(v)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {perms?.canDelete && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleteTarget(v)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    )}
                    <Link href={`/workspace/inventory/vendors/${v.id}`}>
                      <Button variant="secondary" size="sm">
                        Details & Receipts
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : "Add New Vendor"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Vendor Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Company Name"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Phone"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Contact Person"
              value={contactPerson}
              onChange={(e) => setContactPerson(e.target.value)}
            />
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </div>
          <Input
            label="Address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <Textarea
            label="Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save Changes" : "Create Vendor"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`Delete vendor "${deleteTarget?.name}"?`}
        description="Vendors with existing purchase receipts cannot be deleted."
        confirmLabel="Delete Vendor"
      />
    </div>
  );
}
