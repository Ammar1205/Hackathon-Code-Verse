"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Blocks,
  Building2,
  ChevronLeft,
  ChevronRight,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/ui/brand-mark";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useTheme } from "@/components/providers/theme-provider";
import { cn, getInitials } from "@/lib/utils";
import type { SessionUser } from "@/types";

const NAV_ITEMS = [
  { href: "/super-admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/super-admin/organizations", label: "Organizations", icon: Building2 },
  { href: "/super-admin/access-requests", label: "Access Requests", icon: Inbox },
  { href: "/super-admin/users", label: "Platform Users", icon: Users },
  { href: "/super-admin/modules", label: "Module Management", icon: Blocks },
  { href: "/super-admin/settings", label: "Settings", icon: Settings },
];

export function SuperAdminShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { setBranding } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Platform console always uses default Ozorko branding
  useEffect(() => {
    setBranding(null);
  }, [setBranding]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast.success("Signed out.");
    router.push("/login");
    router.refresh();
  }

  function isActive(href: string, exact?: boolean) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  }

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
          <Link href="/super-admin" className="min-w-0">
            <BrandMark
              name="Ozorko"
              subtitle="Platform Console"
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

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {!collapsed && (
            <p className="px-3 pt-1 pb-2 text-[10px] font-bold uppercase tracking-widest text-[var(--text-muted)]">
              Super Admin
            </p>
          )}
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "group/nav relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:translate-x-1",
                  active
                    ? "bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold shadow-2xs"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]",
                  collapsed && "justify-center px-2 hover:translate-x-0 hover:scale-105"
                )}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[var(--brand-primary)]" />
                )}
                <item.icon className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover/nav:scale-110 group-hover/nav:-rotate-6" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border-subtle)] p-3">
          <div
            className={cn(
              "flex items-center gap-2.5 rounded-xl bg-[var(--bg-subtle)]/70 p-2.5",
              collapsed && "justify-center"
            )}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-xs font-bold text-[var(--brand-primary-fg)]">
              {getInitials(user.name)}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {user.name}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  Super Admin
                </p>
              </div>
            )}
          </div>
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
              <BrandMark name="Ozorko" subtitle="Platform Console" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.href, item.exact);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
                      active
                        ? "bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-xl border border-[var(--border-default)] p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden sm:inline-flex items-center gap-2 rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-text)]">
              <Shield className="h-3.5 w-3.5" />
              Super Admin Platform Control
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-1.5 pr-3 py-1 hover:bg-[var(--bg-subtle)] transition-colors cursor-pointer"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--brand-primary)] text-xs font-bold text-[var(--brand-primary-fg)]">
                  {getInitials(user.name)}
                </span>
                <span className="hidden sm:block text-xs font-semibold text-[var(--text-primary)]">
                  {user.name}
                </span>
              </button>

              {profileOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setProfileOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 z-40 w-56 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-1.5 shadow-lg">
                    <div className="px-3 py-2 border-b border-[var(--border-subtle)]">
                      <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {user.email || user.username}
                      </p>
                    </div>
                    <Link
                      href="/super-admin/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] mt-1"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Account & Password
                    </Link>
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
          {children}
        </main>
      </div>
    </div>
  );
}
