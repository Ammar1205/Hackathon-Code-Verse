"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  GitBranch,
  Save,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { ModuleIcon } from "@/components/ui/module-icon";
import { ADMIN_CORE_MODULES, getModulesByGroup } from "@/config/modules";
import { BUSINESS_TYPE_LABELS, type BusinessType, type ModuleId } from "@/types";
import { cn, formatDate } from "@/lib/utils";

interface OrgDetailResponse {
  organization: {
    id: string;
    name: string;
    slug: string;
    businessType: BusinessType;
    ownerName: string;
    email: string;
    phone: string;
    address: string;
    logoUrl: string | null;
    currency: string;
    timezone: string;
    status: "ACTIVE" | "INACTIVE";
    isDemo: boolean;
    createdAt: string;
  };
  enabledModules: ModuleId[];
  branches: Array<{
    id: string;
    name: string;
    code: string;
    address: string;
    phone: string;
    status: string;
    isDefault: boolean;
  }>;
  departmentsCount: number;
  users: Array<{
    id: string;
    name: string;
    username: string;
    email: string;
    role: string;
    status: string;
    lastLoginAt: string | null;
  }>;
}

export default function SuperAdminOrganizationDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const orgId = params.id;

  const [detail, setDetail] = useState<OrgDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Editable Profile State
  const [name, setName] = useState("");
  const [businessType, setBusinessType] = useState<BusinessType>("RESTAURANT");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [currency, setCurrency] = useState("PKR");
  const [timezone, setTimezone] = useState("Asia/Karachi");
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");
  const [savingProfile, setSavingProfile] = useState(false);

  // Modules State
  const [selectedModules, setSelectedModules] = useState<ModuleId[]>([]);
  const [savingModules, setSavingModules] = useState(false);
  const [switching, setSwitching] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/super-admin/organizations/${orgId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load organization");
      setDetail(json);
      setName(json.organization.name);
      setBusinessType(json.organization.businessType);
      setOwnerName(json.organization.ownerName);
      setEmail(json.organization.email);
      setPhone(json.organization.phone);
      setAddress(json.organization.address || "");
      setCurrency(json.organization.currency);
      setTimezone(json.organization.timezone);
      setStatus(json.organization.status);
      setSelectedModules(json.enabledModules || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load organization");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch(`/api/super-admin/organizations/${orgId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          businessType,
          ownerName,
          email,
          phone,
          address,
          currency,
          timezone,
          status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      toast.success("Organization profile saved.");
      loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSavingProfile(false);
    }
  }

  function toggleModule(id: ModuleId) {
    if (ADMIN_CORE_MODULES.includes(id)) return;
    setSelectedModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  }

  async function saveModules() {
    setSavingModules(true);
    try {
      const res = await fetch(`/api/super-admin/organizations/${orgId}/modules`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabledModules: selectedModules }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Module update failed");
      setSelectedModules(json.enabledModules);
      toast.success("Enabled modules updated. Team access synced automatically.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update modules");
    } finally {
      setSavingModules(false);
    }
  }

  async function openWorkspace() {
    setSwitching(true);
    try {
      const res = await fetch("/api/super-admin/switch-organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: orgId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to enter workspace");
      toast.success(`Entered ${detail?.organization.name} workspace`);
      router.push("/workspace");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Switch failed");
    } finally {
      setSwitching(false);
    }
  }

  if (loading) return <PageSkeleton />;
  if (error || !detail) {
    return (
      <ErrorState
        message={error || "Organization not found"}
        onRetry={loadDetail}
      />
    );
  }

  const grouped = getModulesByGroup();

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/super-admin/organizations"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Organizations
        </Link>

        <PageHeader
          title={detail.organization.name}
          description={`Slug: ${detail.organization.slug} • Created ${formatDate(detail.organization.createdAt)}`}
          badge={
            <>
              <StatusBadge status={detail.organization.status} />
              {detail.organization.isDemo && <Badge variant="info">Demo Tenant</Badge>}
            </>
          }
          actions={
            <Button onClick={openWorkspace} loading={switching}>
              Open Organization Workspace
              <ArrowUpRight className="h-4 w-4" />
            </Button>
          }
        />
      </div>

      {/* Organization Profile Form */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Business Details</CardTitle>
            <CardDescription>
              Edit core contact information, regional settings, and activation status
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Business Name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Select
                label="Business Type"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value as BusinessType)}
              >
                {(Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[]).map((bt) => (
                  <option key={bt} value={bt}>
                    {BUSINESS_TYPE_LABELS[bt]}
                  </option>
                ))}
              </Select>
              <Select
                label="Status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as "ACTIVE" | "INACTIVE")
                }
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Owner / Contact Name"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
              />
              <Input
                label="Email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Input
                label="Phone"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
              <Input
                label="Currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
              />
              <Input
                label="Timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" loading={savingProfile}>
                <Save className="h-4 w-4" />
                Save Business Details
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Module Configuration */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[var(--brand-text)]" />
              Enabled Modules ({selectedModules.length})
            </CardTitle>
            <CardDescription>
              Disabling a module immediately removes it from this organization and revokes team member access to it.
            </CardDescription>
          </div>
          <Button onClick={saveModules} loading={savingModules} size="sm">
            <Save className="h-3.5 w-3.5" />
            Save Module Changes
          </Button>
        </CardHeader>
        <CardContent className="space-y-5">
          {grouped.map((group) => (
            <div
              key={group.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-4"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-text)] mb-3">
                {group.label}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {group.modules.map((mod) => {
                  const checked = selectedModules.includes(mod.id);
                  const locked = ADMIN_CORE_MODULES.includes(mod.id);
                  return (
                    <label
                      key={mod.id}
                      className={cn(
                        "flex items-start gap-2.5 rounded-xl border p-3 transition-colors",
                        checked
                          ? "border-[var(--brand-primary)] bg-[var(--brand-soft)]/50"
                          : "border-[var(--border-default)] bg-[var(--bg-surface)]",
                        locked ? "opacity-80 cursor-not-allowed" : "cursor-pointer"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={locked}
                        onChange={() => toggleModule(mod.id)}
                        className="mt-0.5 h-4 w-4 accent-[var(--brand-primary)]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <ModuleIcon
                            name={mod.icon}
                            className="h-3.5 w-3.5 text-[var(--brand-text)] shrink-0"
                          />
                          <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {mod.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                          {mod.description}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Branches & Users Side by Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <GitBranch className="h-4 w-4 text-[var(--brand-text)]" />
                Branches ({detail.branches.length})
              </CardTitle>
              <CardDescription>
                Active locations configured under this organization
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {detail.branches.map((branch) => (
              <div
                key={branch.id}
                className="flex items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {branch.name}
                    </p>
                    <Badge>{branch.code}</Badge>
                    {branch.isDefault && <Badge variant="brand">Default</Badge>}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                    {branch.address || "No address provided"}
                  </p>
                </div>
                <StatusBadge status={branch.status} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--brand-text)]" />
                Organization Users ({detail.users.length})
              </CardTitle>
              <CardDescription>
                Admins and team members belonging to this tenant
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
            {detail.users.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {u.name}
                    </p>
                    <Badge variant={u.role === "ADMIN" ? "brand" : "default"}>
                      {u.role === "ADMIN" ? "Admin" : "Team Member"}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                    @{u.username} {u.email ? `• ${u.email}` : ""}
                  </p>
                </div>
                <StatusBadge status={u.status} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
