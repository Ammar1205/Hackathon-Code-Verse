"use client";

import React, { useCallback, useEffect, useState } from "react";
import { GitBranch, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import type { SerializedBranch } from "@/types";

export default function WorkspaceBranchesPage() {
  const { user, refreshContext } = useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [branches, setBranches] = useState<SerializedBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SerializedBranch | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<SerializedBranch | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadBranches = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/workspace/branches");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load branches");
      setBranches(json.branches || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load branches");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  function openCreate() {
    setEditing(null);
    setName("");
    setCode("");
    setAddress("");
    setPhone("");
    setEmail("");
    setStatus("ACTIVE");
    setModalOpen(true);
  }

  function openEdit(branch: SerializedBranch) {
    setEditing(branch);
    setName(branch.name);
    setCode(branch.code);
    setAddress(branch.address);
    setPhone(branch.phone);
    setEmail(branch.email);
    setStatus(branch.status);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/workspace/branches/${editing.id}`
        : "/api/workspace/branches";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          code: code.trim().toUpperCase(),
          address: address.trim(),
          phone: phone.trim(),
          email: email.trim(),
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");

      toast.success(editing ? "Branch updated." : "Branch created.");
      setModalOpen(false);
      await Promise.all([loadBranches(), refreshContext()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save branch");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/workspace/branches/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      toast.success(`Branch "${deleteTarget.name}" removed.`);
      setDeleteTarget(null);
      await Promise.all([loadBranches(), refreshContext()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete branch");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = branches.filter(
    (b) =>
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.code.toLowerCase().includes(search.toLowerCase()) ||
      b.address.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Branches"
        description="Manage physical stores, restaurant outlets, and warehouses for multi-branch operations."
        actions={
          isAdmin && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Branch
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
              placeholder="Search branches by name, code, or address..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
            />
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadBranches} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<GitBranch className="h-5 w-5" />}
          title="No branches found"
          description="Add your store or outlet locations to scope teams, departments, POS shifts, and inventory."
          action={
            isAdmin && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Add Branch
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((branch) => (
            <Card key={branch.id} className="flex flex-col justify-between">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-bold text-[var(--text-primary)]">
                        {branch.name}
                      </h3>
                      <Badge>{branch.code}</Badge>
                      {branch.isDefault && <Badge variant="brand">Primary</Badge>}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-1">
                      {branch.address || "No address set"}
                    </p>
                  </div>
                  <StatusBadge status={branch.status} />
                </div>

                <div className="text-xs text-[var(--text-secondary)] space-y-1 pt-2 border-t border-[var(--border-subtle)]">
                  <p>Phone: {branch.phone || "—"}</p>
                  <p>Email: {branch.email || "—"}</p>
                </div>

                {isAdmin && (
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEdit(branch)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </Button>
                    {!branch.isDefault && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(branch)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : "Add New Branch"}
        description="Configure branch identification, location, and active status."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Branch Name"
              required
              placeholder="e.g. DHA Phase 5 Branch"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Branch Code"
              required
              placeholder="e.g. DHA-05"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <Input
            label="Address"
            placeholder="Street address, area, city"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Contact Phone"
              placeholder="+92 42 35700000"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label="Contact Email"
              type="email"
              placeholder="branch@business.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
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

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <Button
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save Changes" : "Create Branch"}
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
        description="Departments linked exclusively to this branch will be detached to organization-wide scope. This action cannot be undone."
        confirmLabel="Delete Branch"
      />
    </div>
  );
}
