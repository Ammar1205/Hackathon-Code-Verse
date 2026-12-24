"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Edit3, Landmark, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { FormField, Input, Select, Textarea } from "@/components/ui/form-field";
import { PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney } from "@/lib/money";
import { ACCOUNT_CATEGORY_LABELS, type AccountCategory } from "@/types";

interface AccountRow {
  id: string;
  code: string;
  name: string;
  category: AccountCategory;
  subType: string;
  normalBalance: "DEBIT" | "CREDIT";
  isSystem: boolean;
  status: "ACTIVE" | "INACTIVE";
  description: string;
  debitMinor: number;
  creditMinor: number;
  balanceMinor: number;
  transactionCount: number;
}

const CATEGORIES: AccountCategory[] = [
  "ASSET",
  "LIABILITY",
  "EQUITY",
  "REVENUE",
  "EXPENSE",
];

export default function ChartOfAccountsPage() {
  const { organization, user } = useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [catFilter, setCatFilter] = useState<string>("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AccountRow | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<AccountCategory>("EXPENSE");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [saving, setSaving] = useState(false);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/workspace/finance/accounts");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load accounts");
      setAccounts(json.accounts || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load accounts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  function openCreate() {
    setEditing(null);
    setCode("");
    setName("");
    setCategory("EXPENSE");
    setDescription("");
    setStatus("ACTIVE");
    setModalOpen(true);
  }

  function openEdit(a: AccountRow) {
    setEditing(a);
    setCode(a.code);
    setName(a.name);
    setCategory(a.category);
    setDescription(a.description);
    setStatus(a.status);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing
        ? `/api/workspace/finance/accounts/${editing.id}`
        : "/api/workspace/finance/accounts";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim(),
          name: name.trim(),
          category,
          description: description.trim(),
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save account");
      toast.success(editing ? "Account updated." : "Custom account created.");
      setModalOpen(false);
      loadAccounts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(a: AccountRow) {
    const res = await fetch(`/api/workspace/finance/accounts/${a.id}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      toast.success(`Deleted account ${a.code}.`);
      loadAccounts();
    } else {
      toast.error(json.error || "Could not delete account");
    }
  }

  if (loading) return <PageSkeleton />;

  const filtered =
    catFilter === "ALL"
      ? accounts
      : accounts.filter((a) => a.category === catFilter);

  return (
    <div className="space-y-6">
      <Link
        href="/workspace/finance"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Finance & Ledger
      </Link>

      <PageHeader
        title="Chart of Accounts"
        description="Organization-specific accounting structure with live debit/credit balances. Accounts with posted journals cannot be deleted."
        actions={
          isAdmin ? (
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Custom Account
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setCatFilter("ALL")}
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
            catFilter === "ALL"
              ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
              : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
          }`}
        >
          All ({accounts.length})
        </button>
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCatFilter(c)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              catFilter === c
                ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            {ACCOUNT_CATEGORY_LABELS[c]} (
            {accounts.filter((a) => a.category === c).length})
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Normal</th>
                <th className="px-4 py-3 text-right">Postings</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3">Status</th>
                {isAdmin && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.map((a) => (
                <tr key={a.id} className="hover:bg-[var(--bg-subtle)]/40">
                  <td className="px-4 py-3 font-mono text-xs font-bold">
                    {a.code}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <Landmark className="h-3.5 w-3.5 text-[var(--brand-text)]" />
                      <span className="font-bold text-xs">{a.name}</span>
                      {a.isSystem && <Badge variant="outline">System</Badge>}
                    </div>
                    {a.description && (
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        {a.description}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {ACCOUNT_CATEGORY_LABELS[a.category]}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono">
                    {a.normalBalance}
                  </td>
                  <td className="px-4 py-3 text-right text-xs">
                    {a.transactionCount}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-xs">
                    {formatMoney(a.balanceMinor, organization.currency)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge
                      variant={a.status === "ACTIVE" ? "success" : "neutral"}
                    >
                      {a.status}
                    </Badge>
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(a)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        {!a.isSystem && a.transactionCount === 0 && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDelete(a)}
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
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Account ${editing.code}` : "Create Custom Account"}
        size="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Account Code" required>
              <Input
                required
                disabled={Boolean(editing)}
                placeholder="e.g. 5450"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </FormField>
            <FormField label="Category" required>
              <Select
                disabled={Boolean(editing)}
                value={category}
                onChange={(e) => setCategory(e.target.value as AccountCategory)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {ACCOUNT_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
          <FormField label="Account Name" required>
            <Input
              required
              placeholder="e.g. Packaging & Delivery Supplies"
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
          {editing && !editing.isSystem && (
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
              Save Account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
