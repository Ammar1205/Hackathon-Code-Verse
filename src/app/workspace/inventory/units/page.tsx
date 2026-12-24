"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Scale, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";

interface UnitRow {
  id: string;
  name: string;
  symbol: string;
  description: string;
  status: "ACTIVE" | "INACTIVE";
}

export default function ProductUnitsPage() {
  const { modulePermissions } = useWorkspace();
  const perms = modulePermissions.product_units;

  const [units, setUnits] = useState<UnitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UnitRow | null>(null);
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<UnitRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadUnits = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/workspace/inventory/units");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load units");
      setUnits(json.units || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load units");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUnits();
  }, [loadUnits]);

  function openCreate() {
    setEditing(null);
    setName("");
    setSymbol("");
    setDescription("");
    setStatus("ACTIVE");
    setModalOpen(true);
  }

  function openEdit(u: UnitRow) {
    setEditing(u);
    setName(u.name);
    setSymbol(u.symbol);
    setDescription(u.description);
    setStatus(u.status);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/workspace/inventory/units/${editing.id}`
        : "/api/workspace/inventory/units";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          symbol: symbol.trim(),
          description: description.trim(),
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");

      toast.success(editing ? "Unit updated." : "Product unit created.");
      setModalOpen(false);
      loadUnits();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save unit");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/workspace/inventory/units/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      toast.success(`Unit "${deleteTarget.name}" removed.`);
      setDeleteTarget(null);
      loadUnits();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Units"
        description="Define custom measurement units (Piece, Pack, Box, Kilogram, Bottle, Dozen, etc.) for your organization."
        actions={
          perms?.canCreate && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Unit
            </Button>
          )
        }
      />

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadUnits} />
      ) : units.length === 0 ? (
        <EmptyState
          icon={<Scale className="h-5 w-5" />}
          title="No custom units yet"
          description="Create measurement units such as Piece (pcs), Pack (pk), Box (box), or Kilogram (kg)."
          action={
            perms?.canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add Unit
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
                    <th className="py-3.5 px-5">Unit Name</th>
                    <th className="py-3.5 px-4">Short Symbol</th>
                    <th className="py-3.5 px-4">Description</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {units.map((u) => (
                    <tr key={u.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3.5 px-5 font-semibold text-[var(--text-primary)]">
                        {u.name}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant="brand">{u.symbol}</Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                        {u.description || "—"}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {perms?.canEdit && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEdit(u)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                          )}
                          {perms?.canDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteTarget(u)}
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
        title={editing ? `Edit Unit — ${editing.name}` : "Add Custom Unit"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Unit Name"
              required
              placeholder="e.g. Kilogram, Pack, Box"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Short Symbol"
              required
              placeholder="e.g. kg, pk, box, pcs"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
            />
          </div>
          <Textarea
            label="Description"
            placeholder="Optional notes on how this unit is used..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Select
            label="Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
          >
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </Select>

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save Changes" : "Create Unit"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`Delete unit "${deleteTarget?.name}"?`}
        description="Units currently used by products cannot be deleted."
        confirmLabel="Delete Unit"
      />
    </div>
  );
}
