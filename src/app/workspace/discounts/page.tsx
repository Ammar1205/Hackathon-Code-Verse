"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Pencil, Percent, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney, fromMinor } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import type { DiscountType } from "@/types";

interface DiscountRow {
  id: string;
  name: string;
  type: DiscountType;
  value: number;
  startDate: string | null;
  endDate: string | null;
  minOrderAmountMinor: number;
  status: "ACTIVE" | "INACTIVE";
}

export default function DiscountsPage() {
  const { organization, modulePermissions } = useWorkspace();
  const perms = modulePermissions.discounts;

  const [discounts, setDiscounts] = useState<DiscountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DiscountRow | null>(null);
  const [name, setName] = useState("");
  const [type, setType] = useState<DiscountType>("PERCENTAGE");
  const [value, setValue] = useState("10");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DiscountRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDiscounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/workspace/discounts");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load discounts");
      setDiscounts(json.discounts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load discounts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDiscounts();
  }, [loadDiscounts]);

  function openCreate() {
    setEditing(null);
    setName("");
    setType("PERCENTAGE");
    setValue("10");
    setMinOrderAmount("0");
    setStartDate("");
    setEndDate("");
    setStatus("ACTIVE");
    setModalOpen(true);
  }

  function openEdit(d: DiscountRow) {
    setEditing(d);
    setName(d.name);
    setType(d.type);
    setValue(String(d.value));
    setMinOrderAmount(String(fromMinor(d.minOrderAmountMinor)));
    setStartDate(d.startDate ? d.startDate.slice(0, 10) : "");
    setEndDate(d.endDate ? d.endDate.slice(0, 10) : "");
    setStatus(d.status);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/workspace/discounts/${editing.id}`
        : "/api/workspace/discounts";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          type,
          value: Number(value),
          minOrderAmount: Number(minOrderAmount) || 0,
          startDate: startDate || null,
          endDate: endDate || null,
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save discount");

      toast.success(editing ? "Discount updated." : "Discount created.");
      setModalOpen(false);
      loadDiscounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/workspace/discounts/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Delete failed");
      toast.success("Discount deleted.");
      setDeleteTarget(null);
      loadDiscounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Discount Management"
        description="Configure active percentage and fixed-amount offers validated server-side during POS checkout."
        actions={
          perms?.canCreate && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Create Discount
            </Button>
          )
        }
      />

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDiscounts} />
      ) : discounts.length === 0 ? (
        <EmptyState
          icon={<Percent className="h-5 w-5" />}
          title="No discounts configured"
          description="Create offers such as Weekend Offer, Student Discount, or Flat PKR 500 Off."
          action={
            perms?.canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Create First Discount
              </Button>
            )
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3.5 px-5">Discount Name</th>
                    <th className="py-3.5 px-4">Value</th>
                    <th className="py-3.5 px-4">Min Order</th>
                    <th className="py-3.5 px-4">Schedule</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {discounts.map((d) => (
                    <tr key={d.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3.5 px-5 font-semibold text-[var(--text-primary)]">
                        {d.name}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant="brand">
                          {d.type === "PERCENTAGE"
                            ? `${d.value}% Off`
                            : `${organization.currency} ${d.value.toLocaleString()} Off`}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                        {d.minOrderAmountMinor > 0
                          ? formatMoney(d.minOrderAmountMinor, organization.currency)
                          : "No minimum"}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-muted)]">
                        {d.startDate || d.endDate
                          ? `${d.startDate ? formatDate(d.startDate) : "Any"} → ${
                              d.endDate ? formatDate(d.endDate) : "Ongoing"
                            }`
                          : "Always valid"}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={d.status} />
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {perms?.canEdit && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEdit(d)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                          )}
                          {perms?.canDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteTarget(d)}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : "Create Discount"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Discount Name"
            required
            placeholder="e.g. Weekend Offer, Student 10%"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Discount Type"
              value={type}
              onChange={(e) => setType(e.target.value as DiscountType)}
            >
              <option value="PERCENTAGE">Percentage (%)</option>
              <option value="FIXED">Fixed Amount ({organization.currency})</option>
            </Select>
            <Input
              label={type === "PERCENTAGE" ? "Percentage (1-100)" : `Amount (${organization.currency})`}
              type="number"
              min={0.01}
              max={type === "PERCENTAGE" ? 100 : undefined}
              step="0.01"
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </div>
          <Input
            label={`Minimum Order Amount (${organization.currency})`}
            type="number"
            min={0}
            value={minOrderAmount}
            onChange={(e) => setMinOrderAmount(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Start Date (Optional)"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
            <Input
              label="End Date (Optional)"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
          >
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </Select>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save Changes" : "Create Discount"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`Delete discount "${deleteTarget?.name}"?`}
        description="This removes the discount from POS checkout eligibility."
        confirmLabel="Delete Discount"
      />
    </div>
  );
}
