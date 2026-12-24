"use client";

import React from "react";
import { GitBranch, ShieldCheck, UserCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/states";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { PasswordChangeCard } from "@/components/ui/password-change-card";
import { ModuleIcon } from "@/components/ui/module-icon";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { MODULE_MAP } from "@/config/modules";

export default function WorkspaceAccountPage() {
  const { user, organization, branches, effectiveModules } = useWorkspace();

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="Account & Security"
        description="Review your workspace access scope, customize appearance, and change your password."
      />

      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <UserCircle className="h-4 w-4 text-[var(--brand-text)]" />
              Profile & Access Scope
            </CardTitle>
            <CardDescription>
              Assigned organization, role, and branch permissions
            </CardDescription>
          </div>
          <Badge variant="brand">
            {user.role === "ADMIN"
              ? "Organization Admin"
              : user.role === "SUPER_ADMIN"
              ? "Super Admin"
              : "Team Member"}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Full Name</p>
              <p className="font-semibold text-[var(--text-primary)] mt-0.5">
                {user.name}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Username</p>
              <p className="font-semibold text-[var(--text-primary)] mt-0.5">
                @{user.username}
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-muted)]">Organization</p>
              <p className="font-semibold text-[var(--text-primary)] mt-0.5">
                {organization.name}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
            <p className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <GitBranch className="h-3.5 w-3.5 text-[var(--brand-text)]" />
              Accessible Branches
            </p>
            <div className="flex flex-wrap gap-1.5">
              {branches.map((b) => (
                <Badge key={b.id}>
                  {b.name} ({b.code})
                </Badge>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
            <p className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--brand-text)]" />
              Permitted Modules ({effectiveModules.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {effectiveModules.map((id) => {
                const mod = MODULE_MAP[id];
                if (!mod) return null;
                return (
                  <Badge key={id} variant="brand">
                    <ModuleIcon name={mod.icon} className="h-3 w-3" />
                    {mod.label}
                  </Badge>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Display Theme</CardTitle>
            <CardDescription>
              Switch between Light, Dark, or System appearance. Organization branding adapts automatically to both modes.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ThemeToggle />
        </CardContent>
      </Card>

      <PasswordChangeCard />
    </div>
  );
}
