"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Building2,
  ChevronLeft,
  ChevronRight,
  GitBranch,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Shield,
  UserCircle,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/ui/brand-mark";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { GlobalSearchTrigger } from "@/components/layout/global-search";
import { GuidedTourButton } from "@/components/layout/guided-tour";
import { ModuleIcon } from "@/components/ui/module-icon";
import { Badge } from "@/components/ui/badge";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { MODULE_GROUPS, MODULE_REGISTRY } from "@/config/modules";
import { cn, getInitials } from "@/lib/utils";
import { BUSINESS_TYPE_LABELS, type BusinessType } from "@/types";

export function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    user,
    organization,
    branding,
    effectiveModules,
    branches,
    selectedBranchId,
    setSelectedBranchId,
    availableOrganizations,
    isSuperAdminInspecting,
  } = useWorkspace();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [switchingOrg, setSwitchingOrg] = useState(false);
  const isDemoJudge = user.username.startsWith("judge.");
  const otherDemoTarget: "restaurant" | "retail" =
    organization.slug === "metro-mart-express" ? "restaurant" : "retail";

  async function handleSwitchDemo(target: "restaurant" | "retail") {
    setSwitchingOrg(true);
    try {
      const res = await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not switch demo");
      toast.success(`Switched to ${json.organizationName}`);
      window.location.href = "/workspace";
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Switch failed");
      setSwitchingOrg(false);
    }
  }

  // Build grouped sidebar navigation ONLY for implemented modules the user is permitted to access
  const navGroups = useMemo(() => {
    const allowedSet = new Set(effectiveModules);
    return MODULE_GROUPS.map((group) => ({
      ...group,
      items: MODULE_REGISTRY.filter(
        (m) =>
          m.group === group.id &&
          m.implemented &&
          Boolean(m.route) &&
          allowedSet.has(m.id)
      ),
    })).filter((g) => g.items.length > 0);
  }, [effectiveModules]);

  // Direct URL route-level guard: longest matching module route wins
  const blockedModule = useMemo(() => {
    if (pathname === "/workspace" || pathname.startsWith("/workspace/account")) {
      return null;
    }
    const candidates = MODULE_REGISTRY.filter(
      (m) =>
        m.route &&
        (pathname === m.route || pathname.startsWith(`${m.route}/`))
    ).sort((a, b) => (b.route?.length ?? 0) - (a.route?.length ?? 0));

    const matched = candidates[0];
    if (!matched) return null;
    if (effectiveModules.includes(matched.id)) return null;
    return matched;
  }, [pathname, effectiveModules]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Signed out.");
    router.push("/login");
    router.refresh();
  }

  async function handleSwitchOrganization(orgId: string | null) {
    setSwitchingOrg(true);
    try {
      const res = await fetch("/api/super-admin/switch-organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId: orgId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Switch failed");
      if (!orgId) {
        router.push("/super-admin");
      } else {
        toast.success(`Switched to ${json.organizationName}`);
        router.push("/workspace");
      }
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not switch organization");
    } finally {
      setSwitchingOrg(false);
    }
  }

  function isActive(href: string, exact = false) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarNavContent = (isMobile = false) => (
    <nav className="flex-1 overflow-y-auto p-3 space-y-5">
      <div className="space-y-1">
        <Link
          href="/workspace"
          onClick={() => isMobile && setMobileOpen(false)}
          title={!isMobile && collapsed ? "Overview" : undefined}
          className={cn(
            "group/nav relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-1",
            isActive("/workspace", true)
              ? "bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold shadow-2xs"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
            !isMobile && collapsed && "justify-center px-2 hover:translate-x-0 hover:scale-105"
          )}
        >
          {isActive("/workspace", true) && (
            <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[var(--brand-primary)]" />
          )}
          <LayoutDashboard className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover/nav:scale-110 group-hover/nav:-rotate-6" />
          {(isMobile || !collapsed) && <span>Overview</span>}
        </Link>
      </div>

      {navGroups.map((group) => (
        <div key={group.id} className="space-y-1">
          {(isMobile || !collapsed) && (
            <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
              {group.label}
            </p>
          )}
          {group.items.map((mod) => {
            const href = mod.route!;
            const active = isActive(href);
            return (
              <Link
                key={mod.id}
                href={href}
                onClick={() => isMobile && setMobileOpen(false)}
                title={!isMobile && collapsed ? mod.label : undefined}
                className={cn(
                  "group/nav relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-1",
                  active
                    ? "bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold shadow-2xs"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
                  !isMobile && collapsed && "justify-center px-2 hover:translate-x-0 hover:scale-105"
                )}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[var(--brand-primary)]" />
                )}
                <ModuleIcon
                  name={mod.icon}
                  className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover/nav:scale-110 group-hover/nav:-rotate-6"
                />
                {(isMobile || !collapsed) && (
                  <span className="truncate">{mod.label}</span>
                )}
              </Link>
            );
          })}
        </div>
      ))}

      <div className="space-y-1 pt-2 border-t border-[var(--border-subtle)]">
        {(isMobile || !collapsed) && (
          <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
            Personal
          </p>
        )}
        <Link
          href="/workspace/account"
          onClick={() => isMobile && setMobileOpen(false)}
          title={!isMobile && collapsed ? "Account & Security" : undefined}
          className={cn(
            "group/nav relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-1",
            isActive("/workspace/account")
              ? "bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold shadow-2xs"
              : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
            !isMobile && collapsed && "justify-center px-2 hover:translate-x-0 hover:scale-105"
          )}
        >
          {isActive("/workspace/account") && (
            <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[var(--brand-primary)]" />
          )}
          <UserCircle className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover/nav:scale-110 group-hover/nav:-rotate-6" />
          {(isMobile || !collapsed) && <span>Account & Security</span>}
        </Link>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col border-r border-[var(--border-default)] bg-[var(--bg-surface)] transition-all duration-200 sticky top-0 z-40 h-screen shrink-0",
          collapsed ? "w-[74px]" : "w-64"
        )}
      >
        <div
          className={cn(
            "relative flex h-16 items-center border-b border-[var(--border-subtle)]",
            collapsed ? "justify-center px-2" : "justify-between px-4"
          )}
        >
          <Link href="/workspace" className="min-w-0">
            <BrandMark
              name={organization.name}
              subtitle={
                BUSINESS_TYPE_LABELS[organization.businessType as BusinessType] ||
                organization.businessType
              }
              logoUrl={branding.logoUrl}
              collapsed={collapsed}
            />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-all cursor-pointer",
              collapsed
                ? "absolute -right-3 top-1/2 -translate-y-1/2 z-50 h-6 w-6 rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-sm hover:border-[var(--brand-primary)] hover:text-[var(--brand-text)]"
                : "rounded-lg p-1.5 shrink-0"
            )}
          >
            {collapsed ? (
              <ChevronRight className="h-3.5 w-3.5" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        {sidebarNavContent(false)}

        <div className="border-t border-[var(--border-subtle)] p-3">
          {!collapsed ? (
            <div className="flex items-center justify-between px-2 py-1 text-[11px] text-[var(--text-muted)]">
              <span>Powered by Ozorko</span>
              <Badge variant="brand">{effectiveModules.length} mod</Badge>
            </div>
          ) : (
            <div className="flex justify-center">
              <span
                className="h-2.5 w-2.5 rounded-full bg-[var(--brand-primary)]"
                title={`${effectiveModules.length} modules enabled`}
              />
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          onClick={() => setMobileOpen(false)}
        >
          <div className="oz-backdrop-in fixed inset-0 bg-black/45 backdrop-blur-[2px]" />
          <div
            className="oz-drawer-in relative z-10 w-72 max-w-[82vw] bg-[var(--bg-surface)] h-full flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center justify-between px-4 border-b border-[var(--border-subtle)]">
              <BrandMark
                name={organization.name}
                subtitle={organization.slug}
                logoUrl={branding.logoUrl}
              />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {sidebarNavContent(true)}
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Restricted Judge Demo Switcher Banner */}
        {isDemoJudge && !isSuperAdminInspecting && (
          <div className="bg-[var(--brand-primary)] text-[var(--brand-primary-fg)] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <div className="flex items-center gap-2">
              <Shield className="h-3.5 w-3.5" />
              <span>
                Judge Demo Mode — <strong>{organization.name}</strong> (
                {organization.slug === "metro-mart-express"
                  ? "POS & Inventory Only"
                  : "Full Suite"}
                )
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={switchingOrg}
                onClick={() => handleSwitchDemo(otherDemoTarget)}
                className="inline-flex items-center gap-1 rounded-lg bg-black/20 hover:bg-black/30 px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                Switch to{" "}
                {otherDemoTarget === "retail"
                  ? "Retail Demo (POS + Inventory)"
                  : "Restaurant Demo (Full Suite)"}
              </button>
              <Link
                href="/demo"
                className="hidden sm:inline-flex items-center rounded-lg border border-white/25 px-2 py-1 text-[11px] hover:bg-black/15"
              >
                Compare Orgs
              </Link>
            </div>
          </div>
        )}

        {/* Super Admin Workspace Banner */}
        {isSuperAdminInspecting && (
          <div className="bg-[var(--brand-primary)] text-[var(--brand-primary-fg)] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
            <div className="flex items-center gap-2">
              <Shield className="h-3.5 w-3.5" />
              <span>
                Super Admin Mode — Viewing{" "}
                <strong className="underline">{organization.name}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2">
              {availableOrganizations.length > 0 && (
                <select
                  aria-label="Switch organization workspace"
                  value={organization.id}
                  disabled={switchingOrg}
                  onChange={(e) => handleSwitchOrganization(e.target.value)}
                  className="h-7 rounded-lg bg-black/15 px-2.5 text-xs font-semibold text-current border border-white/25 focus:outline-none"
                >
                  {availableOrganizations.map((org) => (
                    <option
                      key={org.id}
                      value={org.id}
                      className="text-slate-900"
                    >
                      {org.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => handleSwitchOrganization(null)}
                className="inline-flex items-center gap-1 rounded-lg bg-black/20 hover:bg-black/30 px-2.5 py-1 text-xs font-semibold cursor-pointer"
              >
                <ArrowLeft className="h-3 w-3" />
                Platform Console
              </button>
            </div>
          </div>
        )}

        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-xl border border-[var(--border-default)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Branch Selector */}
            <div className="flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5">
              <GitBranch className="h-3.5 w-3.5 text-[var(--brand-text)] shrink-0" />
              <select
                aria-label="Select active branch"
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[var(--text-primary)] focus:outline-none pr-1 max-w-[160px] sm:max-w-[220px]"
              >
                {user.role !== "TEAM_MEMBER" && (
                  <option value="ALL">All Branches ({branches.length})</option>
                )}
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name} ({branch.code})
                  </option>
                ))}
              </select>
            </div>

            {organization.isDemo && (
              <Badge variant="info" className="hidden md:inline-flex">
                Demo Workspace
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <GlobalSearchTrigger />
            <GuidedTourButton />
            <ThemeToggle compact />

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-1.5 pr-3 py-1 hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-xs font-bold text-[var(--brand-primary-fg)]">
                  {getInitials(user.name)}
                </span>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-semibold text-[var(--text-primary)] max-w-[120px] truncate">
                    {user.name}
                  </p>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    {user.role === "ADMIN"
                      ? "Org Admin"
                      : user.role === "SUPER_ADMIN"
                      ? "Super Admin"
                      : "Team Member"}
                  </p>
                </div>
              </button>

              {profileOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setProfileOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 z-40 w-60 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5 shadow-lg">
                    <div className="px-3 py-2 border-b border-[var(--border-subtle)]">
                      <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        @{user.username}
                      </p>
                    </div>
                    <Link
                      href="/workspace/account"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] mt-1"
                    >
                      <UserCircle className="h-3.5 w-3.5" />
                      Account & Password
                    </Link>
                    {(user.role === "ADMIN" || user.role === "SUPER_ADMIN") && (
                      <Link
                        href="/workspace/organization"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                      >
                        <Building2 className="h-3.5 w-3.5" />
                        Organization & Branding
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main
          key={pathname}
          className="oz-page-enter flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto"
        >
          {blockedModule ? (
            <div className="py-16 flex items-center justify-center">
              <div className="max-w-md w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center shadow-xs space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600">
                  <Lock className="h-5 w-5" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    {blockedModule.label} is not available
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    This module is either not enabled for{" "}
                    <strong>{organization.name}</strong> or not assigned to your
                    role. Contact your administrator to request access.
                  </p>
                </div>
                <div className="pt-1">
                  <Link href="/workspace">
                    <Button size="sm">Return to Overview</Button>
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
