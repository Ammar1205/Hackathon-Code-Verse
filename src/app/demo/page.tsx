"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Lock,
  ShieldCheck,
  Store,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/ui/brand-mark";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export default function ExploreDemoPage() {
  const router = useRouter();
  const [launching, setLaunching] = useState<"restaurant" | "retail" | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function launchDemo(target: "restaurant" | "retail") {
    setLaunching(target);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not launch demo workspace.");
      }
      toast.success(`Entered ${json.organizationName} (Restricted Judge Demo)`);
      // Hard navigation guarantees zero stale client context from prior orgs
      window.location.href = json.redirectTo || "/workspace";
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Demo workspace unavailable.";
      setErrorMessage(msg);
      toast.error(msg);
      setLaunching(null);
    }
  }

  return (
    <div className="relative overflow-hidden min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      <div
        aria-hidden="true"
        className="oz-bg-grid pointer-events-none absolute inset-x-0 top-0 h-[420px]"
      />
      <div
        aria-hidden="true"
        className="oz-blob pointer-events-none absolute -top-20 right-[10%] h-72 w-72 rounded-full bg-[var(--brand-primary)]/12 blur-3xl"
      />
      <header className="relative z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <BrandMark name="Ozorko" subtitle="Interactive Judge Demo" />
          </Link>
          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <Link href="/login">
              <Button variant="outline" size="sm">
                Admin Sign In
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 mx-auto max-w-6xl w-full px-4 sm:px-6 py-12 space-y-8">
        <div className="oz-animate-in space-y-3 max-w-3xl">
          <Link
            href="/"
            className="group/back inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform duration-200 group-hover/back:-translate-x-1" />
            Back to Landing Page
          </Link>
          <div className="flex items-center gap-2">
            <Badge variant="brand">
              <ShieldCheck className="h-3 w-3" />
              Restricted Judge Access
            </Badge>
            <Badge variant="outline">Isolated Sample Data</Badge>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Compare Two Independent Organizations on{" "}
            <span className="oz-gradient-text">One Platform</span>
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)]">
            Enter either preconfigured demo workspace instantly without creating
            an account. Switch between them anytime to see how Ozorko enforces
            independent branding, module subscriptions, dashboards, and strict
            tenant data isolation.
          </p>
        </div>

        {errorMessage && (
          <div className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-bold">Demo database not initialized yet</p>
            <p>{errorMessage}</p>
          </div>
        )}

        {/* Side-by-side Organization Comparison */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Organization A: Restaurant Demo */}
          <Card className="group/dcard p-6 flex flex-col justify-between border-[var(--brand-border)]">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E8F6F2] text-[#0D7865] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/dcard:scale-110 group-hover/dcard:-rotate-6">
                    <UtensilsCrossed className="h-6 w-6" />
                  </div>
                  <div>
                    <Badge variant="brand">Full Business Suite</Badge>
                    <h2 className="text-xl font-bold mt-1">
                      Ozorko Demo Restaurant
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Sea-Green Theme • 2 Branches • 26+ Enabled Modules
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Demonstrates a multi-branch hospitality business running POS,
                restaurant floor tables, public QR menu, inventory variations,
                customer credit &amp; EMI installments, HR attendance, expenses,
                double-entry accounting, and executive reports together.
              </p>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  "POS Terminal & Shifts",
                  "Floor Tables & QR Menu",
                  "Inventory & Variations",
                  "Customers, Credit & EMI",
                  "Employees & Attendance",
                  "Expenses & Approvals",
                  "Double-Entry Finance",
                  "Centralized Reports",
                ].map((item) => (
                  <div
                    key={item}
                    className="flex items-center gap-1.5 text-[var(--text-primary)] font-medium"
                  >
                    <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--text-muted)]">
                Scoped Judge Role • POS &amp; Read Access
              </span>
              <Button
                loading={launching === "restaurant"}
                disabled={launching !== null}
                onClick={() => launchDemo("restaurant")}
              >
                Launch Restaurant Demo
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </Card>

          {/* Organization B: Retail Demo */}
          <Card className="group/rcard p-6 flex flex-col justify-between">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/rcard:scale-110 group-hover/rcard:rotate-6">
                    <Store className="h-6 w-6" />
                  </div>
                  <div>
                    <Badge variant="info">POS &amp; Inventory Only</Badge>
                    <h2 className="text-xl font-bold mt-1">
                      Metro Mart Express
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Custom Royal-Blue Branding • 1 Store • Strictly Modular
                    </p>
                  </div>
                </div>
              </div>

              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Demonstrates Ozorko&apos;s modular SaaS isolation: a general
                retail store subscribed ONLY to POS and Inventory. Restaurant
                tables, HR, Payroll, Customers, Expenses, Finance, and Reports
                are completely hidden and blocked on direct URLs.
              </p>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {[
                  { label: "POS Terminal & Shifts", on: true },
                  { label: "Products, Units & SKUs", on: true },
                  { label: "Stock Movements & POs", on: true },
                  { label: "Vendors & Discounts", on: true },
                  { label: "Tables & Digital Menu", on: false },
                  { label: "Customers & EMI", on: false },
                  { label: "HR, Attendance & Payroll", on: false },
                  { label: "Finance & Reports", on: false },
                ].map((item) => (
                  <div
                    key={item.label}
                    className={`flex items-center gap-1.5 font-medium ${
                      item.on
                        ? "text-[var(--text-primary)]"
                        : "text-[var(--text-muted)] line-through opacity-75"
                    }`}
                  >
                    {item.on ? (
                      <Check className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                    ) : (
                      <X className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                    )}
                    <span>{item.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--text-muted)]">
                Scoped Judge Role • POS &amp; Inventory
              </span>
              <Button
                variant="secondary"
                loading={launching === "retail"}
                disabled={launching !== null}
                onClick={() => launchDemo("retail")}
              >
                Launch Retail Demo
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </Card>
        </div>

        {/* Security & Judge Transparency Notice */}
        <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-start gap-2.5 text-[var(--text-secondary)]">
            <Lock className="h-4 w-4 text-[var(--brand-text)] shrink-0 mt-0.5" />
            <span>
              <strong>Controlled Demo Boundaries:</strong> Judge accounts use
              restricted <code className="font-mono">TEAM_MEMBER</code>{" "}
              permissions scoped strictly to isolated demo organizations.
              Super Admin credentials, password changes, platform settings, and
              real customer data are never exposed.
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/request-access")}
            className="shrink-0"
          >
            Request Full Organization
          </Button>
        </div>
      </main>
    </div>
  );
}
