"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Building2,
  Plus,
  Power,
  Search,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { BUSINESS_TYPE_LABELS, type BusinessType } from "@/types";
import { formatDate } from "@/lib/utils";

interface OrgRow {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  ownerName: string;
  email: string;
  phone: string;
  currency: string;
  status: "ACTIVE" | "INACTIVE";
  isDemo: boolean;
  logoUrl: string | null;
  primaryColor: string;
  branchesCount: number;
  usersCount: number;
  enabledModules: string[];
  createdAt: string;
}

export default function SuperAdminOrganizationsPage() {
  const router = useRouter();
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [businessType, setBusinessType] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [toggleTarget, setToggleTarget] = useState<OrgRow | null>(null);
  const [toggling, setToggling] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  const loadOrganizations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (businessType !== "ALL") params.set("businessType", businessType);
      if (statusFilter !== "ALL") params.set("status", statusFilter);

      const res = await fetch(`/api/super-admin/organizations?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load organizations");
      setOrgs(json.organizations || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load organizations");
    } finally {
      setLoading(false);
    }
  }, [search, businessType, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(loadOrganizations, 180);
    return () => clearTimeout(timer);
  }, [loadOrganizations]);

  async function confirmStatusToggle() {
    if (!toggleTarget) return;
    setToggling(true);
    const nextStatus = toggleTarget.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      const res = await fetch(`/api/super-admin/organizations/${toggleTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update status");
      toast.success(
        `${toggleTarget.name} is now ${nextStatus === "ACTIVE" ? "active" : "inactive"}.`
      );
      setToggleTarget(null);
      loadOrganizations();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Status update failed");
    } finally {
      setToggling(false);
    }
  }

  async function enterWorkspace(org: OrgRow) {
    setSwitchingId(org.id);
    try {
      const res = await fetch("/api/super-admin/switch-organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: org.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not open workspace");
      toast.success(`Switched to ${org.name}`);
      router.push("/workspace");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to switch");
    } finally {
      setSwitchingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organizations"
        description="Provision, configure modules, manage status, and enter tenant workspaces."
        actions={
          <Link href="/super-admin/organizations/new">
            <Button>
              <Plus className="h-4 w-4" />
              Create Organization
            </Button>
          </Link>
        }
      />

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by business name, slug, owner, or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                aria-label="Filter by business type"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
              >
                <option value="ALL">All business types</option>
                {(Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[]).map((bt) => (
                  <option key={bt} value={bt}>
                    {BUSINESS_TYPE_LABELS[bt]}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
              >
                <option value="ALL">All statuses</option>
                <option value="ACTIVE">Active only</option>
                <option value="INACTIVE">Inactive only</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadOrganizations} />
      ) : orgs.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="No matching organizations"
          description="Try adjusting your search filters or provision a new business organization."
          action={
            <Link href="/super-admin/organizations/new">
              <Button size="sm">
                <Plus className="h-4 w-4" />
                Create Organization
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-xs)] overflow-hidden">
          <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3.5 pl-4 pr-3">Organization</th>
                    <th className="py-3.5 px-3 whitespace-nowrap">Type</th>
                    <th className="py-3.5 px-3 hidden 2xl:table-cell">Owner / Contact</th>
                    <th className="py-3.5 px-3">Scope</th>
                    <th className="py-3.5 px-3 whitespace-nowrap">Status</th>
                    <th className="py-3.5 px-3 whitespace-nowrap hidden xl:table-cell">Created</th>
                    <th className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {orgs.map((org) => (
                    <tr
                      key={org.id}
                      className="hover:bg-[var(--bg-subtle)]/50 transition-colors"
                    >
                      <td className="py-3.5 pl-4 pr-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {org.logoUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={org.logoUrl}
                              alt={org.name}
                              className="h-9 w-9 rounded-xl border border-[var(--border-default)] object-contain bg-[var(--bg-surface)] p-1 shrink-0"
                            />
                          ) : (
                            <div
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold text-white"
                              style={{ backgroundColor: org.primaryColor || "#159A80" }}
                            >
                              {org.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Link
                                href={`/super-admin/organizations/${org.id}`}
                                className="font-semibold text-[var(--text-primary)] hover:text-[var(--brand-text)] truncate max-w-[190px]"
                              >
                                {org.name}
                              </Link>
                              {org.isDemo && <Badge variant="info">Demo</Badge>}
                            </div>
                            <p className="text-xs text-[var(--text-muted)] truncate max-w-[200px]">
                              {org.slug} • {org.currency}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[200px] 2xl:hidden">
                              {org.ownerName} • {org.email}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)] xl:hidden">
                              {formatDate(org.createdAt)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                        {BUSINESS_TYPE_LABELS[org.businessType] || org.businessType}
                      </td>
                      <td className="py-3.5 px-3 hidden 2xl:table-cell">
                        <p className="text-xs font-medium text-[var(--text-primary)] truncate max-w-[160px]">
                          {org.ownerName}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] truncate max-w-[160px]">
                          {org.email}
                        </p>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex flex-wrap gap-1 max-w-[155px]">
                          <Badge variant="brand">
                            {org.enabledModules.length} mod
                          </Badge>
                          <Badge>{org.branchesCount} br</Badge>
                          <Badge>{org.usersCount} usr</Badge>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <StatusBadge status={org.status} />
                      </td>
                      <td className="py-3.5 px-3 text-xs text-[var(--text-muted)] whitespace-nowrap hidden xl:table-cell">
                        {formatDate(org.createdAt)}
                      </td>
                      <td className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1 shrink-0">
                          <Link href={`/super-admin/organizations/${org.id}`}>
                            <Button variant="outline" size="sm" className="px-2">
                              <Settings2 className="h-3.5 w-3.5" />
                              Manage
                            </Button>
                          </Link>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="px-2"
                            loading={switchingId === org.id}
                            onClick={() => enterWorkspace(org)}
                          >
                            Open
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            title={
                              org.status === "ACTIVE"
                                ? "Deactivate organization"
                                : "Activate organization"
                            }
                            onClick={() => setToggleTarget(org)}
                          >
                            <Power
                              className={`h-4 w-4 ${
                                org.status === "ACTIVE"
                                  ? "text-emerald-600"
                                  : "text-red-500"
                              }`}
                            />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        onConfirm={confirmStatusToggle}
        loading={toggling}
        variant={toggleTarget?.status === "ACTIVE" ? "danger" : "primary"}
        title={
          toggleTarget?.status === "ACTIVE"
            ? `Deactivate ${toggleTarget?.name}?`
            : `Activate ${toggleTarget?.name}?`
        }
        description={
          toggleTarget?.status === "ACTIVE"
            ? "Users belonging to this organization will be unable to sign in or access workspace APIs until reactivated."
            : "This will restore workspace access for active users of this organization."
        }
        confirmLabel={
          toggleTarget?.status === "ACTIVE" ? "Deactivate" : "Activate"
        }
      />
    </div>
  );
}
