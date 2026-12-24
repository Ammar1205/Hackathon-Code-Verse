"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Pencil,
  Plus,
  Trash2,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney } from "@/lib/money";

interface TableRow {
  id: string;
  branchId: string;
  tableNumber: string;
  name: string;
  capacity: number;
  status: "ACTIVE" | "INACTIVE";
  occupancyStatus: "AVAILABLE" | "OCCUPIED";
  activeDraftId: string | null;
  activeDraft: {
    id: string;
    draftNumber: string;
    totalMinor: number;
    itemCount: number;
    source: string;
  } | null;
}

export default function TablesPage() {
  const router = useRouter();
  const { organization, branches, selectedBranchId, modulePermissions } =
    useWorkspace();
  const perms = modulePermissions.tables;
  const activeBranchId =
    selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id || "";

  const [tables, setTables] = useState<TableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TableRow | null>(null);
  const [tableNumber, setTableNumber] = useState("");
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState("4");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<TableRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadTables = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = activeBranchId
        ? `?branchId=${encodeURIComponent(activeBranchId)}`
        : "";
      const res = await fetch(`/api/workspace/tables${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load tables");
      setTables(json.tables || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load tables");
    } finally {
      setLoading(false);
    }
  }, [activeBranchId]);

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  function handleTableClick(t: TableRow) {
    if (t.status !== "ACTIVE") return;
    if (t.occupancyStatus === "OCCUPIED" && t.activeDraftId) {
      router.push(`/workspace/pos?draftId=${t.activeDraftId}`);
    } else {
      router.push(`/workspace/pos?tableId=${t.id}`);
    }
  }

  function openCreate() {
    setEditing(null);
    setTableNumber(String(tables.length + 1).padStart(2, "0"));
    setName(`Table ${String(tables.length + 1).padStart(2, "0")}`);
    setCapacity("4");
    setStatus("ACTIVE");
    setModalOpen(true);
  }

  function openEdit(t: TableRow) {
    setEditing(t);
    setTableNumber(t.tableNumber);
    setName(t.name);
    setCapacity(String(t.capacity));
    setStatus(t.status);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/workspace/tables/${editing.id}`
        : "/api/workspace/tables";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: activeBranchId || undefined,
          tableNumber: tableNumber.trim(),
          name: name.trim(),
          capacity: Number(capacity) || 4,
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");

      toast.success(editing ? "Table updated." : "Table created.");
      setModalOpen(false);
      loadTables();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save table");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/workspace/tables/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      toast.success("Table removed.");
      setDeleteTarget(null);
      loadTables();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  const occupiedCount = tables.filter((t) => t.occupancyStatus === "OCCUPIED").length;
  const availableCount = tables.filter(
    (t) => t.status === "ACTIVE" && t.occupancyStatus === "AVAILABLE"
  ).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Table Floor & Occupancy"
        description="Click an available table to start a dine-in order in POS, or click an occupied table to open its active draft."
        badge={
          <div className="flex gap-1.5">
            <Badge variant="success">{availableCount} Available</Badge>
            <Badge variant="warning">{occupiedCount} Occupied</Badge>
          </div>
        }
        actions={
          perms?.canCreate && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Table
            </Button>
          )
        }
      />

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTables} />
      ) : tables.length === 0 ? (
        <EmptyState
          icon={<UtensilsCrossed className="h-5 w-5" />}
          title="No tables configured for this branch"
          description="Add dining tables to enable visual occupancy tracking, table-linked drafts, and table-specific QR menu codes."
          action={
            perms?.canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add First Table
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {tables.map((t) => {
            const occupied = t.occupancyStatus === "OCCUPIED";
            return (
              <Card
                key={t.id}
                className={`transition-all ${
                  t.status === "INACTIVE"
                    ? "opacity-55"
                    : occupied
                    ? "border-amber-400 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/15"
                    : "border-[var(--brand-border)] hover:shadow-[var(--shadow-sm)]"
                }`}
              >
                <CardContent className="p-4 flex flex-col justify-between h-full gap-3">
                  <button
                    type="button"
                    onClick={() => handleTableClick(t)}
                    disabled={t.status !== "ACTIVE"}
                    className="text-left space-y-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-[var(--text-primary)]">
                        {t.name}
                      </span>
                      <Badge variant={occupied ? "warning" : "success"}>
                        {occupied ? "Occupied" : "Available"}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <Users className="h-3.5 w-3.5" />
                      <span>Seats {t.capacity}</span>
                      <span>• #{t.tableNumber}</span>
                    </div>

                    {occupied && t.activeDraft ? (
                      <div className="rounded-xl bg-[var(--bg-surface)] border border-amber-200 dark:border-amber-900 p-2.5 text-xs space-y-0.5">
                        <div className="flex justify-between font-mono font-bold">
                          <span>{t.activeDraft.draftNumber}</span>
                          <span>
                            {formatMoney(
                              t.activeDraft.totalMinor,
                              organization.currency
                            )}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {t.activeDraft.itemCount} items • Click to open in POS
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs font-semibold text-[var(--brand-text)] pt-1">
                        Click to start Dine-In →
                      </p>
                    )}
                  </button>

                  {(perms?.canEdit || perms?.canDelete) && (
                    <div className="flex justify-end gap-1 pt-2 border-t border-[var(--border-subtle)]">
                      {perms?.canEdit && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEdit(t)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {perms?.canDelete && !occupied && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeleteTarget(t)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="sm"
        title={editing ? `Edit ${editing.name}` : "Add Restaurant Table"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Table Number"
              required
              placeholder="01"
              value={tableNumber}
              onChange={(e) => setTableNumber(e.target.value)}
            />
            <Input
              label="Capacity (Seats)"
              type="number"
              min={1}
              max={50}
              required
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
            />
          </div>
          <Input
            label="Display Name"
            required
            placeholder="Table 01"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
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
              {editing ? "Save Changes" : "Create Table"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`Delete ${deleteTarget?.name}?`}
        description="This removes the table from this branch's floor layout."
        confirmLabel="Delete Table"
      />
    </div>
  );
}
