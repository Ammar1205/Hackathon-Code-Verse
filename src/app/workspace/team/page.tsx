"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  KeyRound,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  ShieldCheck,
  UserCog,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { ModuleIcon } from "@/components/ui/module-icon";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { getModulesByGroup, MODULE_MAP } from "@/config/modules";
import { cn, formatRelativeTime } from "@/lib/utils";
import type { ModuleId } from "@/types";

interface ModuleAccessEntry {
  moduleId: ModuleId;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
}

interface TeamMemberRow {
  id: string;
  name: string;
  username: string;
  email: string;
  role: "ADMIN" | "TEAM_MEMBER";
  status: "ACTIVE" | "INACTIVE";
  branchIds: string[];
  employeeRefId: string | null;
  moduleAccess: ModuleAccessEntry[];
  lastLoginAt: string | null;
  createdAt: string;
}

interface BranchLite {
  id: string;
  name: string;
  code: string;
  status: string;
}

interface UnlinkedEmployeeOption {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  branchId: string;
  designation: string;
}

function WorkspaceTeamContent() {
  const searchParams = useSearchParams();
  const { user } = useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [members, setMembers] = useState<TeamMemberRow[]>([]);
  const [branches, setBranches] = useState<BranchLite[]>([]);
  const [unlinkedEmployees, setUnlinkedEmployees] = useState<
    UnlinkedEmployeeOption[]
  >([]);
  const [orgEnabledModules, setOrgEnabledModules] = useState<ModuleId[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [prefilledParamHandled, setPrefilledParamHandled] = useState(false);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TeamMemberRow | null>(null);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [employeeRefId, setEmployeeRefId] = useState("");
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);
  const [selectedModules, setSelectedModules] = useState<
    Record<string, ModuleAccessEntry>
  >({});
  const [saving, setSaving] = useState(false);

  // Password Reset Modal
  const [resetTarget, setResetTarget] = useState<TeamMemberRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetting, setResetting] = useState(false);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/workspace/team");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load team");
      setMembers(json.members || []);
      setBranches(json.branches || []);
      setUnlinkedEmployees(json.unlinkedEmployees || []);
      setOrgEnabledModules(json.orgEnabledModules || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load team");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) loadTeam();
  }, [isAdmin, loadTeam]);

  // Support "Create Login" button from Employee Profile (/workspace/team?employeeId=...)
  useEffect(() => {
    const qEmpId = searchParams.get("employeeId");
    if (!qEmpId || prefilledParamHandled || unlinkedEmployees.length === 0) return;
    const match = unlinkedEmployees.find((e) => e.id === qEmpId);
    if (match) {
      setPrefilledParamHandled(true);
      setEditing(null);
      setName(match.fullName);
      setUsername(
        match.fullName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ".")
          .replace(/^\.+|\.+$/g, "")
      );
      setEmail(match.email || "");
      setPassword("");
      setEmployeeRefId(match.employeeCode);
      setSelectedBranches(match.branchId ? [match.branchId] : branches[0] ? [branches[0].id] : []);
      setSelectedModules({});
      setModalOpen(true);
    }
  }, [searchParams, prefilledParamHandled, unlinkedEmployees, branches]);

  if (!isAdmin) {
    return (
      <EmptyState
        icon={<UserCog className="h-5 w-5" />}
        title="Administrator access required"
        description="Only organization administrators can manage team logins and module permissions."
      />
    );
  }

  function generateTempPassword(setter: (v: string) => void) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#";
    let pwd = "Tm";
    for (let i = 0; i < 10; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setter(pwd);
  }

  function openCreate() {
    setEditing(null);
    setName("");
    setUsername("");
    setEmail("");
    setPassword("");
    setEmployeeRefId("");
    setSelectedBranches(branches[0] ? [branches[0].id] : []);
    setSelectedModules({});
    setModalOpen(true);
  }

  function openEdit(member: TeamMemberRow) {
    setEditing(member);
    setName(member.name);
    setUsername(member.username);
    setEmail(member.email);
    setPassword("");
    setEmployeeRefId(member.employeeRefId || "");
    setSelectedBranches(member.branchIds);
    const map: Record<string, ModuleAccessEntry> = {};
    for (const entry of member.moduleAccess) {
      map[entry.moduleId] = { ...entry };
    }
    setSelectedModules(map);
    setModalOpen(true);
  }

  function toggleBranch(id: string) {
    setSelectedBranches((prev) =>
      prev.includes(id) ? prev.filter((b) => b !== id) : [...prev, id]
    );
  }

  function toggleModule(modId: ModuleId) {
    setSelectedModules((prev) => {
      const next = { ...prev };
      if (next[modId]) {
        delete next[modId];
      } else {
        // Note: products creation defaults to false unless explicitly enabled
        next[modId] = {
          moduleId: modId,
          canCreate: modId !== "products",
          canEdit: false,
          canDelete: false,
          canApprove: false,
        };
      }
      return next;
    });
  }

  function toggleModuleFlag(
    modId: ModuleId,
    flag: "canCreate" | "canEdit" | "canDelete" | "canApprove"
  ) {
    setSelectedModules((prev) => {
      const current = prev[modId];
      if (!current) return prev;
      return {
        ...prev,
        [modId]: { ...current, [flag]: !current[flag] },
      };
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const moduleAccess = Object.values(selectedModules);
      if (editing) {
        const res = await fetch(`/api/workspace/team/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            branchIds: selectedBranches,
            employeeRefId: employeeRefId.trim() || null,
            moduleAccess,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Update failed");
        toast.success(`Updated ${name}.`);
      } else {
        const res = await fetch("/api/workspace/team", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: name.trim(),
            username: username.trim(),
            email: email.trim(),
            password,
            branchIds: selectedBranches,
            employeeRefId: employeeRefId.trim() || null,
            moduleAccess,
          }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Creation failed");
        toast.success(`Team login "${username}" created.`);
      }
      setModalOpen(false);
      loadTeam();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save team member");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(member: TeamMemberRow) {
    const nextStatus = member.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      const res = await fetch(`/api/workspace/team/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Status update failed");
      toast.success(
        `${member.name} is now ${nextStatus === "ACTIVE" ? "active" : "deactivated"}.`
      );
      loadTeam();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update status");
    }
  }

  async function handlePasswordReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    try {
      const res = await fetch(
        `/api/workspace/team/${resetTarget.id}/reset-password`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ newPassword }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Password reset failed");
      toast.success(json.message || "Credentials reset.");
      setResetTarget(null);
      setNewPassword("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setResetting(false);
    }
  }

  const branchNameMap = new Map(branches.map((b) => [b.id, b.name]));
  const orgEnabledSet = new Set<ModuleId>(orgEnabledModules);
  const assignableGroups = getModulesByGroup()
    .map((g) => ({
      ...g,
      modules: g.modules.filter(
        (m) =>
          orgEnabledSet.has(m.id) &&
          m.group !== "administration" // Team members cannot receive org-admin modules
      ),
    }))
    .filter((g) => g.modules.length > 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team Management"
        description="Issue team logins, assign branch access, and scope module permissions strictly within your organization's enabled modules."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Create Team Login
          </Button>
        }
      />

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTeam} />
      ) : members.length === 0 ? (
        <EmptyState
          icon={<UserCog className="h-5 w-5" />}
          title="No team accounts yet"
          description="Create logins for cashiers, branch managers, or store operators with tailored branch and module permissions."
          action={
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Create Team Login
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3.5 px-5">Member</th>
                    <th className="py-3.5 px-4">Role</th>
                    <th className="py-3.5 px-4">Branches</th>
                    <th className="py-3.5 px-4">Module Access</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Last Login</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {members.map((m) => (
                    <tr key={m.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {m.name}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          @{m.username}
                          {m.email ? ` • ${m.email}` : ""}
                          {m.employeeRefId ? ` • Emp #${m.employeeRefId}` : ""}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={m.role === "ADMIN" ? "brand" : "default"}>
                          {m.role === "ADMIN" ? "Org Admin" : "Team Member"}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1">
                          {m.role === "ADMIN" ? (
                            <Badge variant="outline">All Branches</Badge>
                          ) : m.branchIds.length === 0 ? (
                            <span className="text-xs text-[var(--text-muted)]">
                              Unassigned
                            </span>
                          ) : (
                            m.branchIds.map((bid) => (
                              <Badge key={bid}>
                                {branchNameMap.get(bid) || "Branch"}
                              </Badge>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {m.role === "ADMIN" ? (
                          <Badge variant="brand">Full Org Entitlements</Badge>
                        ) : m.moduleAccess.length === 0 ? (
                          <span className="text-xs text-[var(--text-muted)]">
                            Overview only
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {m.moduleAccess.slice(0, 3).map((a) => (
                              <Badge key={a.moduleId} variant="brand">
                                {MODULE_MAP[a.moduleId]?.label || a.moduleId}
                              </Badge>
                            ))}
                            {m.moduleAccess.length > 3 && (
                              <Badge>+{m.moduleAccess.length - 3} more</Badge>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={m.status} />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-muted)]">
                        {m.lastLoginAt ? formatRelativeTime(m.lastLoginAt) : "Never"}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {m.role === "TEAM_MEMBER" ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEdit(m)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Reset password"
                              onClick={() => {
                                setResetTarget(m);
                                setNewPassword("");
                              }}
                            >
                              <KeyRound className="h-4 w-4 text-[var(--brand-text)]" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title={
                                m.status === "ACTIVE"
                                  ? "Deactivate login"
                                  : "Activate login"
                              }
                              onClick={() => toggleStatus(m)}
                            >
                              <Power
                                className={`h-4 w-4 ${
                                  m.status === "ACTIVE"
                                    ? "text-emerald-600"
                                    : "text-red-500"
                                }`}
                              />
                            </Button>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--text-muted)]">
                            Owner Account
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Create / Edit Team Member Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="xl"
        title={
          editing ? `Edit Team Member — ${editing.name}` : "Create Team Login"
        }
        description="Assign branch scope and modules strictly within your organization's enabled modules."
      >
        <form onSubmit={handleSave} className="space-y-5">
          {!editing && unlinkedEmployees.length > 0 && (
            <div className="rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)]/40 p-3 space-y-1.5">
              <label className="block text-xs font-bold text-[var(--text-primary)]">
                Link Existing Employee Record (Optional — prevents duplicate logins)
              </label>
              <select
                aria-label="Select existing employee"
                value={employeeRefId}
                onChange={(e) => {
                  const code = e.target.value;
                  setEmployeeRefId(code);
                  const emp = unlinkedEmployees.find((x) => x.employeeCode === code);
                  if (emp) {
                    setName(emp.fullName);
                    if (!username) {
                      setUsername(
                        emp.fullName
                          .toLowerCase()
                          .replace(/[^a-z0-9]+/g, ".")
                          .replace(/^\.+|\.+$/g, "")
                      );
                    }
                    if (emp.email) setEmail(emp.email);
                    if (emp.branchId) setSelectedBranches([emp.branchId]);
                  }
                }}
                className="w-full h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)]"
              >
                <option value="">Standalone Team Login (Not linked to an employee)</option>
                {unlinkedEmployees.map((emp) => (
                  <option key={emp.id} value={emp.employeeCode}>
                    {emp.fullName} ({emp.employeeCode}) — {emp.designation}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Login Username"
              required
              disabled={Boolean(editing)}
              placeholder="e.g. bilal.cashier"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Email (Optional)"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Employee Reference ID (HR Prep)"
              placeholder="e.g. EMP-104 (optional)"
              hint="Links this login to an Employee record in the upcoming HR module"
              value={employeeRefId}
              onChange={(e) => setEmployeeRefId(e.target.value)}
            />
          </div>

          {!editing && (
            <div className="flex items-end gap-2 max-w-md">
              <Input
                label="Initial Password"
                type="text"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => generateTempPassword(setPassword)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Generate
              </Button>
            </div>
          )}

          {/* Branch Assignment */}
          <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              Assigned Branches
            </p>
            <div className="flex flex-wrap gap-2">
              {branches.map((branch) => {
                const active = selectedBranches.includes(branch.id);
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => toggleBranch(branch.id)}
                    className={cn(
                      "rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      active
                        ? "border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]"
                        : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    )}
                  >
                    {branch.name} ({branch.code})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Module Permissions (Strictly Capped to Organization Enabled Modules) */}
          <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[var(--brand-text)]" />
                  Module Access & Action Permissions
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Only modules enabled for your organization appear here. Inventory product creation is off by default unless explicitly checked.
                </p>
              </div>
              <Badge variant="brand">
                {Object.keys(selectedModules).length} selected
              </Badge>
            </div>

            {assignableGroups.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No operational modules are enabled for this organization yet.
              </p>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {assignableGroups.map((group) => (
                  <div
                    key={group.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-text)] mb-2">
                      {group.label}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {group.modules.map((mod) => {
                        const entry = selectedModules[mod.id];
                        const enabled = Boolean(entry);
                        return (
                          <div
                            key={mod.id}
                            className={cn(
                              "rounded-xl border p-2.5 transition-colors",
                              enabled
                                ? "border-[var(--brand-primary)] bg-[var(--brand-soft)]/40"
                                : "border-[var(--border-default)] bg-[var(--bg-surface)]"
                            )}
                          >
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={enabled}
                                onChange={() => toggleModule(mod.id)}
                                className="h-4 w-4 accent-[var(--brand-primary)]"
                              />
                              <ModuleIcon
                                name={mod.icon}
                                className="h-3.5 w-3.5 text-[var(--brand-text)]"
                              />
                              <span className="text-xs font-semibold text-[var(--text-primary)]">
                                {mod.label}
                              </span>
                            </label>

                            {enabled && entry && (
                              <div className="mt-2 pl-6 flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">
                                {(
                                  [
                                    ["canCreate", "Create"],
                                    ["canEdit", "Edit"],
                                    ["canDelete", "Delete"],
                                    ["canApprove", "Approve"],
                                  ] as const
                                ).map(([flag, label]) => (
                                  <label
                                    key={flag}
                                    className="inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={entry[flag]}
                                      onChange={() =>
                                        toggleModuleFlag(mod.id, flag)
                                      }
                                      className="h-3.5 w-3.5 accent-[var(--brand-primary)]"
                                    />
                                    {label}
                                  </label>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <Button
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save Changes" : "Create Team Member"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Admin Credential Reset Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        size="sm"
        title={`Reset Password — ${resetTarget?.name}`}
        description="Sets a new login password and signs out any existing active sessions for this team member."
      >
        <form onSubmit={handlePasswordReset} className="space-y-4">
          <div className="flex items-end gap-2">
            <Input
              label="New Password"
              type="text"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => generateTempPassword(setNewPassword)}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => setResetTarget(null)}
              disabled={resetting}
            >
              Cancel
            </Button>
            <Button type="submit" loading={resetting}>
              Reset Password
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function WorkspaceTeamPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <WorkspaceTeamContent />
    </Suspense>
  );
}
