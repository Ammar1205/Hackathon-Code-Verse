"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Layers, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import type { SerializedDepartment } from "@/types";

export default function WorkspaceDepartmentsPage() {
  const { user, branches } = useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [departments, setDepartments] = useState<SerializedDepartment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SerializedDepartment | null>(null);
  const [name, setName] = useState("");
  const [branchId, setBranchId] = useState<string>("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SerializedDepartment | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs =
        branchFilter !== "ALL"
          ? `?branchId=${encodeURIComponent(branchFilter)}`
          : "";
      const res = await fetch(`/api/workspace/departments${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load departments");
      setDepartments(json.departments || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load departments");
    } finally {
      setLoading(false);
    }
  }, [branchFilter]);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  function openCreate() {
    setEditing(null);
    setName("");
    setBranchId("");
    setDescription("");
    setStatus("ACTIVE");
    setModalOpen(true);
  }

  function openEdit(dept: SerializedDepartment) {
    setEditing(dept);
    setName(dept.name);
    setBranchId(dept.branchId || "");
    setDescription(dept.description);
    setStatus(dept.status);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/workspace/departments/${editing.id}`
        : "/api/workspace/departments";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          branchId: branchId || null,
          description: description.trim(),
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save department");
      toast.success(editing ? "Department updated." : "Department created.");
      setModalOpen(false);
      loadDepartments();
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
      const res = await fetch(`/api/workspace/departments/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      toast.success(`Department "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      loadDepartments();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = departments.filter(
    (d) =>
      d.name.toLowerCase().includes(search.toLowerCase()) ||
      d.description.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Departments"
        description="Structure teams into functional departments across your organization or specific branches."
        actions={
          isAdmin && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Department
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7 relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search departments..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
            <div className="sm:col-span-5">
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                aria-label="Filter departments by branch"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="ALL">All branches & organization-wide</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDepartments} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Layers className="h-5 w-5" />}
          title="No departments configured"
          description="Create operational departments such as Kitchen, Counter POS, Warehouse, or Accounts."
          action={
            isAdmin && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add Department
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
                    <th className="py-3.5 px-5">Department</th>
                    <th className="py-3.5 px-4">Branch Scope</th>
                    <th className="py-3.5 px-4">Description</th>
                    <th className="py-3.5 px-4">Status</th>
                    {isAdmin && (
                      <th className="py-3.5 px-5 text-right">Actions</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {filtered.map((dept) => (
                    <tr key={dept.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3.5 px-5 font-semibold text-[var(--text-primary)]">
                        {dept.name}
                      </td>
                      <td className="py-3.5 px-4">
                        {dept.branchName ? (
                          <Badge variant="brand">{dept.branchName}</Badge>
                        ) : (
                          <Badge>All Branches</Badge>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)] max-w-md">
                        {dept.description || "—"}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={dept.status} />
                      </td>
                      {isAdmin && (
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEdit(dept)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteTarget(dept)}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </div>
                        </td>
                      )}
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
        title={editing ? `Edit ${editing.name}` : "Add Department"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Department Name"
            required
            placeholder="e.g. Kitchen Operations"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Select
            label="Branch Association (Optional)"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
          >
            <option value="">Organization-wide (All Branches)</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </Select>
          <Textarea
            label="Description"
            placeholder="Responsibilities or operational scope..."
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

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <Button
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save Changes" : "Create Department"}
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
        description="This permanently removes the department record from your organization."
        confirmLabel="Delete Department"
      />
    </div>
  );
}
