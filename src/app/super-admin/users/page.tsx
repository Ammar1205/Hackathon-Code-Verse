"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Search, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { formatDate, formatRelativeTime } from "@/lib/utils";

interface PlatformUserRow {
  id: string;
  name: string;
  username: string;
  email: string;
  role: "SUPER_ADMIN" | "ADMIN" | "TEAM_MEMBER";
  status: string;
  organizationId: string | null;
  organizationName: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export default function SuperAdminUsersPage() {
  const [users, setUsers] = useState<PlatformUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (roleFilter !== "ALL") params.set("role", roleFilter);
      const res = await fetch(`/api/super-admin/users?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load users");
      setUsers(json.users || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load users");
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter]);

  useEffect(() => {
    const t = setTimeout(loadUsers, 180);
    return () => clearTimeout(t);
  }, [loadUsers]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Users"
        description="Directory of all Super Admins, Organization Admins, and Team Members across Ozorko."
      />

      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8 relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by name, username, or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
            <div className="sm:col-span-4">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                aria-label="Filter by role"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="ALL">All roles</option>
                <option value="SUPER_ADMIN">Super Admin</option>
                <option value="ADMIN">Organization Admin</option>
                <option value="TEAM_MEMBER">Team Member</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadUsers} />
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No matching users"
          description="Adjust your search or role filter to view platform accounts."
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3.5 px-5">User</th>
                    <th className="py-3.5 px-4">Role</th>
                    <th className="py-3.5 px-4">Organization</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4">Last Sign In</th>
                    <th className="py-3.5 px-5">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {u.name}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          @{u.username} {u.email ? `• ${u.email}` : ""}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            u.role === "SUPER_ADMIN"
                              ? "info"
                              : u.role === "ADMIN"
                              ? "brand"
                              : "default"
                          }
                        >
                          {u.role === "SUPER_ADMIN"
                            ? "Super Admin"
                            : u.role === "ADMIN"
                            ? "Org Admin"
                            : "Team Member"}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {u.organizationId && u.organizationName ? (
                          <Link
                            href={`/super-admin/organizations/${u.organizationId}`}
                            className="font-semibold text-[var(--brand-text)] hover:underline"
                          >
                            {u.organizationName}
                          </Link>
                        ) : (
                          <span className="text-[var(--text-muted)]">
                            Platform-wide
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={u.status} />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                        {u.lastLoginAt ? formatRelativeTime(u.lastLoginAt) : "Never"}
                      </td>
                      <td className="py-3.5 px-5 text-xs text-[var(--text-muted)]">
                        {formatDate(u.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
