"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Edit3, Plus, Tag, Trash2 } from "lucide-react";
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

interface ExpenseCategoryRow {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  status: "ACTIVE" | "INACTIVE";
  expenseCount: number;
  totalAmountMinor: number;
}

export default function ExpenseCategoriesPage() {
  const { organization, user } = useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<ExpenseCategoryRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseCategoryRow | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [saving, setSaving] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/workspace/expenses/categories");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load categories");
      setCategories(json.categories || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load categories");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  function openCreate() {
    setEditing(null);
    setName("");
    setDescription("");
    setStatus("ACTIVE");
    setModalOpen(true);
  }

  function openEdit(c: ExpenseCategoryRow) {
    setEditing(c);
    setName(c.name);
    setDescription(c.description);
    setStatus(c.status);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/workspace/expenses/categories/${editing.id}`
        : "/api/workspace/expenses/categories";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      toast.success(editing ? "Category updated." : "Expense category created.");
      setModalOpen(false);
      loadCategories();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save category");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(c: ExpenseCategoryRow) {
    const res = await fetch(`/api/workspace/expenses/categories/${c.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(`Deleted "${c.name}".`);
      loadCategories();
    } else {
      toast.error(json.error || "Could not delete category");
    }
  }

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expense Categories"
        description="Configure standard and custom expense categories for your organization."
        actions={
          isAdmin ? (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Category
            </Button>
          ) : undefined
        }
      />

      <Card className="overflow-hidden">
        {categories.length === 0 ? (
          <EmptyState
            icon={<Tag className="h-5 w-5" />}
            title="No expense categories"
            description="Create categories to organize operational expenses."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3 text-right">Claims</th>
                  <th className="px-4 py-3 text-right">Total Logged</th>
                  <th className="px-4 py-3">Status</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-bold">
                      {c.name}{" "}
                      {c.isSystem && (
                        <Badge variant="outline" className="ml-1.5">
                          Default
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {c.description || "—"}
                    </td>
                    <td className="px-4 py-3 text-right">{c.expenseCount}</td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {formatMoney(c.totalAmountMinor, organization.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={c.status === "ACTIVE" ? "success" : "neutral"}>
                        {c.status}
                      </Badge>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(c)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          {c.expenseCount === 0 && !c.isSystem && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(c)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-red-500" />
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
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
        title={editing ? "Edit Expense Category" : "Add Expense Category"}
        size="sm"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <FormField label="Category Name" required>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </FormField>
          <FormField label="Description">
            <Textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormField>
          {editing && (
            <FormField label="Status">
              <Select
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as "ACTIVE" | "INACTIVE")
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </Select>
            </FormField>
          )}
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Category
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
