"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Blocks, Save } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { ModuleIcon } from "@/components/ui/module-icon";
import {
  ADMIN_CORE_MODULES,
  getModulesByGroup,
  MODULE_REGISTRY,
} from "@/config/modules";
import { cn } from "@/lib/utils";
import type { ModuleId } from "@/types";

interface OrgSummary {
  id: string;
  name: string;
  slug: string;
  enabledModules: ModuleId[];
}

export default function SuperAdminModulesPage() {
  const [orgs, setOrgs] = useState<OrgSummary[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [draftModules, setDraftModules] = useState<ModuleId[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrgs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/super-admin/organizations");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load organizations");
      const list: OrgSummary[] = json.organizations || [];
      setOrgs(list);
      if (list.length > 0) {
        const current = list.find((o) => o.id === selectedOrgId) || list[0];
        setSelectedOrgId(current.id);
        setDraftModules(current.enabledModules);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load modules");
    } finally {
      setLoading(false);
    }
  }, [selectedOrgId]);

  useEffect(() => {
    loadOrgs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selectOrg(id: string) {
    setSelectedOrgId(id);
    const found = orgs.find((o) => o.id === id);
    setDraftModules(found ? found.enabledModules : []);
  }

  function toggleModule(id: ModuleId) {
    if (ADMIN_CORE_MODULES.includes(id)) return;
    setDraftModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  }

  async function saveChanges() {
    if (!selectedOrgId) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/super-admin/organizations/${selectedOrgId}/modules`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabledModules: draftModules }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update modules");
      toast.success("Organization module entitlements updated.");
      setOrgs((prev) =>
        prev.map((o) =>
          o.id === selectedOrgId
            ? { ...o, enabledModules: json.enabledModules }
            : o
        )
      );
      setDraftModules(json.enabledModules);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <PageSkeleton />;
  if (error) return <ErrorState message={error} onRetry={loadOrgs} />;

  const grouped = getModulesByGroup();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Module Management"
        description={`Central registry of ${MODULE_REGISTRY.length} Ozorko business modules and per-organization entitlements.`}
      />

      {orgs.length === 0 ? (
        <EmptyState
          icon={<Blocks className="h-5 w-5" />}
          title="No organizations available"
          description="Create an organization first to assign or customize module entitlements."
        />
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full justify-between">
              <div className="flex items-center gap-3 flex-wrap">
                <label
                  htmlFor="org-module-select"
                  className="text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Configure Organization:
                </label>
                <select
                  id="org-module-select"
                  value={selectedOrgId}
                  onChange={(e) => selectOrg(e.target.value)}
                  className="h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm font-semibold text-[var(--text-primary)]"
                >
                  {orgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.enabledModules.length} enabled)
                    </option>
                  ))}
                </select>
                <Badge variant="brand">{draftModules.length} active</Badge>
              </div>
              <Button onClick={saveChanges} loading={saving} size="sm">
                <Save className="h-3.5 w-3.5" />
                Save Entitlements
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {grouped.map((group) => (
              <div
                key={group.id}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-4"
              >
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-text)]">
                      {group.label}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {group.description}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {group.modules.map((mod) => {
                    const checked = draftModules.includes(mod.id);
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
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] truncate">
                              <ModuleIcon
                                name={mod.icon}
                                className="h-3.5 w-3.5 text-[var(--brand-text)] shrink-0"
                              />
                              {mod.label}
                            </span>
                            {mod.implemented ? (
                              <Badge variant="success">Active Route</Badge>
                            ) : (
                              <Badge variant="outline">Registered</Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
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
      )}
    </div>
  );
}
