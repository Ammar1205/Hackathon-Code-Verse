"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Inbox,
  Plus,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { EmptyState, ErrorState, PageHeader, PageSkeleton, StatCard } from "@/components/ui/states";
import { BUSINESS_TYPE_LABELS, type BusinessType } from "@/types";
import { formatRelativeTime } from "@/lib/utils";

interface OverviewResponse {
  metrics: {
    totalOrganizations: number;
    activeOrganizations: number;
    inactiveOrganizations: number;
    totalBranches?: number;
    totalUsers: number;
    pendingAccessRequests: number;
  };
  distribution: Array<{
    businessType: BusinessType;
    label: string;
    count: number;
  }>;
  moduleDistribution?: Array<{
    moduleId: string;
    count: number;
  }>;
  recentOrganizations: Array<{
    id: string;
    name: string;
    slug: string;
    businessType: BusinessType;
    ownerName: string;
    status: string;
    isDemo: boolean;
    branchesCount: number;
    modulesCount: number;
    usersCount: number;
    createdAt: string;
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    actorName: string;
    actorRole: string;
    summary: string;
    createdAt: string;
  }>;
}

export default function SuperAdminOverviewPage() {
  const router = useRouter();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [switchingOrgId, setSwitchingOrgId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/super-admin/overview");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load overview");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load overview");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  async function openWorkspace(orgId: string) {
    setSwitchingOrgId(orgId);
    try {
      const res = await fetch("/api/super-admin/switch-organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: orgId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to enter workspace");
      toast.success(`Entered ${json.organizationName} workspace`);
      router.push("/workspace");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to switch workspace");
    } finally {
      setSwitchingOrgId(null);
    }
  }

  if (loading) return <PageSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        message={error || "Overview data unavailable"}
        onRetry={loadOverview}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Overview"
        description="Monitor organizations, active tenants, platform users, and incoming business access requests."
        actions={
          <Link href="/super-admin/organizations/new">
            <Button>
              <Plus className="h-4 w-4" />
              Create Organization
            </Button>
          </Link>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Organizations"
          value={data.metrics.totalOrganizations}
          sublabel={`${data.metrics.inactiveOrganizations} inactive`}
          icon={<Building2 className="h-5 w-5" />}
          accent
        />
        <StatCard
          label="Active Organizations"
          value={data.metrics.activeOrganizations}
          sublabel={`${data.metrics.totalBranches ?? 0} total branches provisioned`}
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="Total Users"
          value={data.metrics.totalUsers}
          sublabel="Across all roles and tenants"
          icon={<Users className="h-5 w-5" />}
        />
        <StatCard
          label="Pending Access Requests"
          value={data.metrics.pendingAccessRequests}
          sublabel="Awaiting platform review"
          icon={<Inbox className="h-5 w-5" />}
        />
      </div>

      {/* Charts + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Organizations by Business Type</CardTitle>
              <CardDescription>
                Live distribution of provisioned organizations across industries
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {data.distribution.length === 0 ? (
              <EmptyState
                compact
                icon={<Building2 className="h-5 w-5" />}
                title="No organizations yet"
                description="Create your first organization to see industry distribution."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.distribution}
                    margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--border-subtle)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        border: "1px solid var(--border-default)",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Organizations"
                      fill="var(--brand-primary)"
                      radius={[8, 8, 0, 0]}
                      maxBarSize={48}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Recent Platform Activity</CardTitle>
              <CardDescription>
                Audit trail of recent onboarding and administration actions
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {data.recentActivity.length === 0 ? (
              <EmptyState
                compact
                icon={<Activity className="h-5 w-5" />}
                title="No activity logged yet"
                description="Platform actions will appear here automatically."
              />
            ) : (
              <div className="space-y-3.5 max-h-64 overflow-y-auto pr-1">
                {data.recentActivity.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-3 pb-3 border-b border-[var(--border-subtle)] last:border-0 last:pb-0"
                  >
                    <span className="mt-1.5 h-2 w-2 rounded-full bg-[var(--brand-primary)] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[var(--text-primary)] leading-snug">
                        {item.summary}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                        {item.actorName} • {formatRelativeTime(item.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Organizations Table */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Recent Organizations</CardTitle>
            <CardDescription>
              Latest business tenants provisioned on Ozorko
            </CardDescription>
          </div>
          <Link href="/super-admin/organizations">
            <Button variant="outline" size="sm">
              View all organizations
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="p-0">
          {data.recentOrganizations.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Building2 className="h-5 w-5" />}
                title="No organizations created yet"
                description="Start by onboarding a business organization with its admin account and modules."
                action={
                  <Link href="/super-admin/organizations/new">
                    <Button size="sm">Create first organization</Button>
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3 px-5">Organization</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Branches</th>
                    <th className="py-3 px-4">Modules</th>
                    <th className="py-3 px-4">Users</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {data.recentOrganizations.map((org) => (
                    <tr
                      key={org.id}
                      className="hover:bg-[var(--bg-subtle)]/50 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/super-admin/organizations/${org.id}`}
                            className="font-semibold text-[var(--text-primary)] hover:text-[var(--brand-text)]"
                          >
                            {org.name}
                          </Link>
                          {org.isDemo && <Badge variant="info">Demo</Badge>}
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {org.slug} • {org.ownerName}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                        {BUSINESS_TYPE_LABELS[org.businessType] || org.businessType}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-[var(--text-primary)]">
                        {org.branchesCount}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant="brand">{org.modulesCount} enabled</Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-[var(--text-primary)]">
                        {org.usersCount}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={org.status} />
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Link href={`/super-admin/organizations/${org.id}`}>
                            <Button variant="outline" size="sm">
                              Manage
                            </Button>
                          </Link>
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={switchingOrgId === org.id}
                            onClick={() => openWorkspace(org.id)}
                          >
                            Workspace
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
