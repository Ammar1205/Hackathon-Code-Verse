"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  GitBranch,
  LayoutDashboard,
  MonitorSmartphone,
  Package,
  Palette,
  Receipt,
  Scale,
  Users,
} from "lucide-react";
import { OzorkoLogoIcon } from "@/components/ui/brand-mark";
import { SpotlightSurface } from "@/components/ui/motion-2d";
import { cn } from "@/lib/utils";

const PREVIEW_BARS = [42, 58, 51, 74, 66, 86, 79];
const PREVIEW_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function LandingDashboardPreview() {
  return (
    <div className="oz-animate-in oz-stagger-4 relative mx-auto mt-6 max-w-5xl">
      {/* Smooth Animated 2D Sea-Green Wave placed strictly BETWEEN the buttons and the preview window */}
      <div
        aria-hidden="true"
        className="pointer-events-none relative mx-auto mb-3 h-14 sm:h-16 w-full max-w-4xl overflow-hidden"
        style={{
          maskImage:
            "linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)",
          WebkitMaskImage:
            "linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)",
        }}
      >
        {/* Back wave layer */}
        <div className="oz-wave-track-slow absolute inset-x-0 bottom-0 h-full opacity-55">
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="h-full w-1/2 shrink-0"
          >
            <path
              d="M0,70 C150,15 300,110 450,60 C600,10 750,105 900,55 C1050,12 1125,85 1200,70 L1200,120 L0,120 Z"
              fill="var(--brand-primary)"
              fillOpacity="0.22"
            />
            <path
              d="M0,70 C150,15 300,110 450,60 C600,10 750,105 900,55 C1050,12 1125,85 1200,70"
              fill="none"
              stroke="var(--brand-primary)"
              strokeWidth="3"
              strokeOpacity="0.4"
            />
          </svg>
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="h-full w-1/2 shrink-0"
          >
            <path
              d="M0,70 C150,15 300,110 450,60 C600,10 750,105 900,55 C1050,12 1125,85 1200,70 L1200,120 L0,120 Z"
              fill="var(--brand-primary)"
              fillOpacity="0.22"
            />
            <path
              d="M0,70 C150,15 300,110 450,60 C600,10 750,105 900,55 C1050,12 1125,85 1200,70"
              fill="none"
              stroke="var(--brand-primary)"
              strokeWidth="3"
              strokeOpacity="0.4"
            />
          </svg>
        </div>

        {/* Front wave layer */}
        <div className="oz-wave-track absolute inset-x-0 bottom-0 h-[85%] opacity-90">
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="h-full w-1/2 shrink-0"
          >
            <path
              d="M0,58 C200,112 350,8 600,60 C850,112 1000,14 1200,58 L1200,120 L0,120 Z"
              fill="var(--brand-primary)"
              fillOpacity="0.32"
            />
            <path
              d="M0,58 C200,112 350,8 600,60 C850,112 1000,14 1200,58"
              fill="none"
              stroke="var(--brand-primary)"
              strokeWidth="4"
              strokeOpacity="0.85"
            />
          </svg>
          <svg
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            className="h-full w-1/2 shrink-0"
          >
            <path
              d="M0,58 C200,112 350,8 600,60 C850,112 1000,14 1200,58 L1200,120 L0,120 Z"
              fill="var(--brand-primary)"
              fillOpacity="0.32"
            />
            <path
              d="M0,58 C200,112 350,8 600,60 C850,112 1000,14 1200,58"
              fill="none"
              stroke="var(--brand-primary)"
              strokeWidth="4"
              strokeOpacity="0.85"
            />
          </svg>
        </div>
      </div>

      {/* Main Application Window with Cursor-Tracking 2D Spotlight */}
      <SpotlightSurface className="relative z-10 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-md)] overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-hover)]">
        {/* Window Chrome */}
        <div className="relative z-[1] flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 px-4 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80 transition-transform duration-200 hover:scale-150" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80 transition-transform duration-200 hover:scale-150" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80 transition-transform duration-200 hover:scale-150" />
          </div>
          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-medium text-[var(--text-muted)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]">
            app.ozorko.com / workspace
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-[var(--brand-text)]">
            <span className="oz-pulse-dot h-2 w-2 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary)]" />
            Live workspace
          </div>
        </div>

        {/* Workspace Shell */}
        <div className="relative z-[1] grid grid-cols-1 md:grid-cols-12 min-h-[400px]">
          {/* Left Sidebar */}
          <div className="hidden md:flex md:col-span-3 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
            <div className="group/brand flex items-center gap-2 px-2 pb-3 mb-2 border-b border-[var(--border-subtle)]">
              <OzorkoLogoIcon className="h-6 w-6" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                  Ozorko Demo Kitchen
                </p>
                <p className="text-[10px] text-[var(--text-muted)]">
                  Restaurant Suite
                </p>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              {[
                { label: "Overview", icon: LayoutDashboard, active: true },
                { label: "POS Terminal", icon: MonitorSmartphone },
                { label: "Order Desk", icon: ClipboardList },
                { label: "Products", icon: Package },
                { label: "Customers", icon: Users },
                { label: "Expenses", icon: Receipt },
                { label: "Reports", icon: BarChart3 },
                { label: "Branches", icon: GitBranch },
                { label: "Organization", icon: Building2 },
              ].map((item) => (
                <div
                  key={item.label}
                  className={cn(
                    "group/pnav relative flex items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium transition-all duration-200 hover:translate-x-1.5 cursor-default",
                    item.active
                      ? "bg-[var(--brand-soft)] text-[var(--brand-text)] font-semibold"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  )}
                >
                  {item.active && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-[var(--brand-primary)]" />
                  )}
                  <item.icon className="h-3.5 w-3.5 shrink-0 transition-transform duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/pnav:scale-120 group-hover/pnav:-rotate-12" />
                  <span className="truncate">{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Main Content Area */}
          <div className="md:col-span-9 bg-[var(--bg-canvas)]/70 p-4 sm:p-5 space-y-4">
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Workspace Overview
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Branch: Gulberg Flagship (GLB-01)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--brand-primary)]">
                  All Branches
                </span>
                <span className="oz-btn-shine rounded-lg bg-[var(--brand-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-primary-fg)] shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-btn-glow)]">
                  Open POS
                </span>
              </div>
            </div>

            {/* Metric Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                { label: "Shift Sales", val: "PKR 148,500", tag: "POS" },
                { label: "Active Orders", val: "18", tag: "Order Desk" },
                { label: "Low Stock", val: "4 items", tag: "Inventory" },
                { label: "Staff On Duty", val: "12 / 14", tag: "Attendance" },
              ].map((tile) => (
                <div
                  key={tile.label}
                  className="group/tile relative overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-hover)]"
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-[var(--brand-primary)] transition-transform duration-300 group-hover/tile:scale-x-100"
                  />
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] transition-colors group-hover/tile:text-[var(--brand-text)]">
                      {tile.label}
                    </span>
                    <span className="rounded-md bg-[var(--brand-soft)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--brand-text)] transition-transform duration-200 group-hover/tile:scale-110">
                      {tile.tag}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-[var(--text-primary)] transition-transform duration-200 origin-left group-hover/tile:scale-[1.03]">
                    {tile.val}
                  </p>
                </div>
              ))}
            </div>

            {/* Chart & Activity Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-7 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 transition-all duration-300 hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-sm)]">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Weekly Branch Sales Activity
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">
                      Hover bars to inspect daily share
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold text-[var(--brand-text)] bg-[var(--brand-soft)] px-2 py-0.5 rounded-full">
                    7 Days
                  </span>
                </div>
                <div className="flex items-end justify-between gap-2 h-28 pt-3">
                  {PREVIEW_BARS.map((height, idx) => (
                    <div
                      key={PREVIEW_DAYS[idx]}
                      className="group/bar relative flex-1 flex flex-col items-center gap-1.5 h-full justify-end cursor-pointer"
                    >
                      <span className="pointer-events-none absolute -top-2 rounded-md bg-[var(--text-primary)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--bg-surface)] opacity-0 -translate-y-1 transition-all duration-200 group-hover/bar:opacity-100 group-hover/bar:-translate-y-2 shadow-xs">
                        {height}%
                      </span>
                      <div
                        className="oz-bar-grow w-full rounded-t-lg transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/bar:scale-y-108 group-hover/bar:!bg-[var(--brand-primary)] group-hover/bar:shadow-[0_-4px_14px_rgba(21,154,128,0.35)]"
                        style={{
                          height: `${height}%`,
                          animationDelay: `${200 + idx * 75}ms`,
                          backgroundColor:
                            idx === 5
                              ? "var(--brand-primary)"
                              : "var(--brand-border)",
                        }}
                      />
                      <span className="text-[10px] text-[var(--text-muted)] transition-colors group-hover/bar:text-[var(--brand-text)] group-hover/bar:font-bold">
                        {PREVIEW_DAYS[idx]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-5 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 transition-all duration-300 hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-sm)]">
                <p className="text-xs font-semibold text-[var(--text-primary)] mb-2.5">
                  Recent Branch Events
                </p>
                <div className="space-y-2 text-[11px]">
                  {[
                    {
                      title: "Shift #14 reconciled",
                      meta: "Main Counter • Cashier Bilal",
                      dot: "bg-[var(--brand-primary)] text-[var(--brand-primary)]",
                      pulse: true,
                    },
                    {
                      title: "Stock request approved",
                      meta: "DHA Branch • 6 SKU items",
                      dot: "bg-amber-500 text-amber-500",
                    },
                    {
                      title: "Order #2048 completed",
                      meta: "Dine-in • Table 07",
                      dot: "bg-emerald-500 text-emerald-500",
                    },
                    {
                      title: "Branding theme applied",
                      meta: "Organization Settings",
                      dot: "bg-sky-500 text-sky-500",
                    },
                  ].map((ev) => (
                    <div
                      key={ev.title}
                      className="flex items-start gap-2 rounded-lg p-1.5 -mx-1 transition-all duration-200 hover:translate-x-1.5 hover:bg-[var(--brand-soft)]/50 cursor-default"
                    >
                      <span
                        className={cn(
                          "mt-1 h-2 w-2 rounded-full shrink-0",
                          ev.pulse && "oz-pulse-dot",
                          ev.dot
                        )}
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--text-primary)] truncate">
                          {ev.title}
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)] truncate">
                          {ev.meta}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </SpotlightSurface>

      {/* Floating Animated 2D UI Callouts (desktop only — always above preview window) */}
      <div className="oz-float group/fc1 hidden lg:flex items-center gap-2.5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-3.5 py-2.5 shadow-[var(--shadow-md)] absolute z-30 hover:z-40 -left-6 bottom-12 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-108 hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-hover)] cursor-default">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--status-warning-bg)] text-[var(--status-warning-text)] transition-transform duration-300 group-hover/fc1:rotate-12 group-hover/fc1:scale-110">
          <AlertTriangle className="h-4 w-4" />
        </div>
        <div>
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            Inventory Alert
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            4 items below branch threshold
          </p>
        </div>
      </div>

      <div className="oz-float-delayed group/fc2 hidden lg:flex items-center gap-2.5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-3.5 py-2.5 shadow-[var(--shadow-md)] absolute z-30 hover:z-40 -right-5 top-32 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-108 hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-hover)] cursor-default">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)] transition-transform duration-300 group-hover/fc2:-rotate-12 group-hover/fc2:scale-110">
          <CheckCircle2 className="h-4 w-4" />
        </div>
        <div>
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            Order #2049 Paid
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            POS synced • Gulberg Branch
          </p>
        </div>
      </div>

      <div className="oz-float group/fc3 hidden xl:flex items-center gap-2.5 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-3.5 py-2.5 shadow-[var(--shadow-md)] absolute z-30 hover:z-40 -right-6 bottom-10 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-108 hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-hover)] cursor-default">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--status-info-bg)] text-[var(--status-info-text)] transition-transform duration-300 group-hover/fc3:rotate-12 group-hover/fc3:scale-110">
          <Scale className="h-4 w-4" />
        </div>
        <div>
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            Double-Entry Balanced
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Revenue + COGS auto-posted
          </p>
        </div>
      </div>
    </div>
  );
}

const DEMO_BRANDS = [
  {
    name: "Ozorko Default",
    type: "Sea Green",
    primary: "#159A80",
    soft: "#E8F6F2",
    text: "#0D7865",
  },
  {
    name: "Saffron Grill",
    type: "Warm Amber",
    primary: "#C25E00",
    soft: "#FEF3E6",
    text: "#9A4700",
  },
  {
    name: "Indigo Mart",
    type: "Deep Indigo",
    primary: "#3B5BDB",
    soft: "#EDF2FF",
    text: "#2B44B0",
  },
  {
    name: "Crimson Roast",
    type: "Burgundy",
    primary: "#B91C4A",
    soft: "#FCECEF",
    text: "#8F1438",
  },
];

export function BrandingShowcaseInteractive() {
  const [selected, setSelected] = useState(0);
  const current = DEMO_BRANDS[selected];

  return (
    <SpotlightSurface className="oz-card-interactive rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-sm)]">
      <div className="relative z-[1] flex items-center justify-between gap-2 pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <Palette
            className="h-4 w-4 transition-transform duration-300 hover:rotate-12"
            style={{ color: current.primary }}
          />
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            Live Brand Palette Preview
          </span>
        </div>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">
          Click a business palette
        </span>
      </div>

      <div className="relative z-[1] mt-4 flex flex-wrap gap-2">
        {DEMO_BRANDS.map((brand, idx) => (
          <button
            key={brand.name}
            type="button"
            onClick={() => setSelected(idx)}
            className={cn(
              "inline-flex items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-all duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:scale-105 active:scale-95 cursor-pointer",
              selected === idx
                ? "border-transparent shadow-sm scale-[1.04]"
                : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            )}
            style={
              selected === idx
                ? { backgroundColor: brand.soft, color: brand.text }
                : undefined
            }
          >
            <span
              className="h-3 w-3 rounded-full transition-transform duration-200"
              style={{ backgroundColor: brand.primary }}
            />
            {brand.name}
          </button>
        ))}
      </div>

      <div
        key={current.name}
        className="relative z-[1] oz-animate-in mt-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 transition-colors duration-300"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl text-white font-bold text-sm shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:scale-115 hover:-rotate-12"
              style={{ backgroundColor: current.primary }}
            >
              {current.name.slice(0, 2).toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {current.name}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Auto-extracted primary: {current.primary}
              </p>
            </div>
          </div>
          <span
            className="oz-btn-shine rounded-lg px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-transform duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:scale-105 cursor-default"
            style={{ backgroundColor: current.primary }}
          >
            Primary Action
          </span>
        </div>
        <div className="mt-3.5 grid grid-cols-3 gap-2">
          <div
            className="rounded-lg px-3 py-2 text-xs font-semibold transition-transform duration-200 hover:-translate-y-0.5"
            style={{ backgroundColor: current.soft, color: current.text }}
          >
            Active Sidebar
          </div>
          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)] transition-transform duration-200 hover:-translate-y-0.5">
            Readable Surface
          </div>
          <div className="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-2 flex items-center gap-1.5 text-xs text-[var(--text-secondary)] transition-transform duration-200 hover:-translate-y-0.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: current.primary }}
            />
            Chart Accent
          </div>
        </div>
      </div>
    </SpotlightSurface>
  );
}