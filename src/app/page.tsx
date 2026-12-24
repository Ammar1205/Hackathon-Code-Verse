import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarClock,
  Check,
  CreditCard,
  GitBranch,
  Layers,
  MonitorSmartphone,
  Package,
  Palette,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
  UserCheck,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { BrandMark } from "@/components/ui/brand-mark";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Reveal2D, SpotlightSurface } from "@/components/ui/motion-2d";
import {
  BrandingShowcaseInteractive,
  LandingDashboardPreview,
} from "@/components/landing/dashboard-preview";
import { MODULE_GROUPS, MODULE_REGISTRY } from "@/config/modules";

const CORE_CAPABILITIES = [
  {
    icon: MonitorSmartphone,
    title: "POS and Sales Operations",
    description:
      "Fast counter checkout, cashier shifts, held drafts, order desks, and QR digital menus built for busy daily service.",
  },
  {
    icon: Package,
    title: "Inventory Management",
    description:
      "Track products, custom units, branch stock requests, and supplier records from one structured catalog.",
  },
  {
    icon: CalendarClock,
    title: "Customer and Installment Management",
    description:
      "Maintain customer directories, credit limits, receivable balances, and structured installment payment schedules.",
  },
  {
    icon: UserCheck,
    title: "Employees and Attendance",
    description:
      "Connect staff profiles, daily attendance logs, overtime approvals, and salary payments to branch operations.",
  },
  {
    icon: Wallet,
    title: "Finance and Reports",
    description:
      "Monitor expense claims, approval queues, unified transaction ledgers, chart of accounts, and branch reports.",
  },
  {
    icon: GitBranch,
    title: "Multi-Branch Management",
    description:
      "Operate multiple stores or outlets under one organization with branch-level teams, departments, and scoped access.",
  },
];

const BUSINESS_TYPES = [
  {
    icon: UtensilsCrossed,
    title: "Restaurants & Cafes",
    description:
      "POS checkout, shift tracking, order desk, digital menu, kitchen departments, and ingredient stock requests.",
  },
  {
    icon: Store,
    title: "Retail Stores",
    description:
      "Multi-branch catalog control, cashier shifts, vendor records, staff permissions, and clear financial summaries.",
  },
  {
    icon: Layers,
    title: "General Stores",
    description:
      "Product units, fast counter billing, everyday expense approvals, and reliable inventory replenishment.",
  },
  {
    icon: Truck,
    title: "Wholesale Businesses",
    description:
      "Bulk order drafts, vendor management, customer credit ledgers, and multi-warehouse branch visibility.",
  },
  {
    icon: CreditCard,
    title: "Installment Businesses",
    description:
      "Dedicated customer credit profiles, installment schedules, payment collections, and accounting integration.",
  },
];

const WORKFLOW_STEPS = [
  {
    step: "01",
    title: "Request workspace access",
    description:
      "Share your business type, branch count, and the operational modules you need. No bloated tiers or unused tools.",
  },
  {
    step: "02",
    title: "Provisioned by platform admin",
    description:
      "Your isolated organization workspace is configured with your exact enabled modules, branches, and admin credentials.",
  },
  {
    step: "03",
    title: "Brand, assign teams, and run",
    description:
      "Upload your logo to style your workspace, add branches and departments, and grant scoped access to your team.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Navigation */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-md transition-shadow duration-300">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center">
            <BrandMark name="Ozorko" />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--text-secondary)]"
          >
            <a
              href="#features"
              className="oz-nav-underline hover:text-[var(--text-primary)] transition-colors"
            >
              Features
            </a>
            <a
              href="#solutions"
              className="oz-nav-underline hover:text-[var(--text-primary)] transition-colors"
            >
              Solutions
            </a>
            <a
              href="#branding"
              className="oz-nav-underline hover:text-[var(--text-primary)] transition-colors"
            >
              Branding
            </a>
            <a
              href="#how-it-works"
              className="oz-nav-underline hover:text-[var(--text-primary)] transition-colors"
            >
              How it works
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <Link
              href="/login"
              className="inline-flex h-9 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 text-sm font-semibold text-[var(--text-primary)] transition-all duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:scale-[1.03] hover:border-[var(--brand-primary)] hover:bg-[var(--bg-subtle)] hover:shadow-xs active:scale-95"
            >
              Sign in
            </Link>
            <Link
              href="/request-access"
              className="group/cta oz-btn-shine hidden sm:inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--brand-primary)] px-4 text-sm font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] transition-all duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:scale-[1.03] hover:shadow-[var(--shadow-btn-glow)] active:scale-95 shadow-xs"
            >
              Request access
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/cta:translate-x-1" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="oz-hero-beam relative overflow-hidden border-b border-[var(--border-subtle)] bg-[linear-gradient(180deg,var(--brand-soft)_0%,var(--bg-canvas)_58%)]">
          {/* Architectural 2D Grid Mesh */}
          <div
            aria-hidden="true"
            className="oz-bg-grid pointer-events-none absolute inset-0"
          />

          {/* Decorative Rotating 2D Geometric Orbit Rings */}
          <div
            aria-hidden="true"
            className="oz-orbit-ring pointer-events-none absolute -top-44 left-1/2 -ml-[310px] hidden sm:block h-[620px] w-[620px] rounded-full border border-dashed border-[var(--brand-primary)]/15"
          />
          <div
            aria-hidden="true"
            className="oz-orbit-ring-reverse pointer-events-none absolute -top-24 left-1/2 -ml-[220px] hidden sm:block h-[440px] w-[440px] rounded-full border border-[var(--brand-primary)]/10"
          />

          {/* Ambient Drifting 2D Sea-Green Orbs */}
          <div
            aria-hidden="true"
            className="oz-blob pointer-events-none absolute -top-20 left-[14%] h-80 w-80 rounded-full bg-[var(--brand-primary)]/14 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="oz-blob-delayed pointer-events-none absolute top-28 right-[12%] h-72 w-72 rounded-full bg-emerald-400/12 blur-3xl"
          />

          <div className="relative mx-auto max-w-7xl px-4 pt-16 pb-20 sm:px-6 sm:pt-20 lg:px-8 lg:pt-24">
            <div className="mx-auto max-w-3xl text-center">
              <div className="oz-animate-in group/pill inline-flex items-center gap-2 rounded-full border border-[var(--brand-border)] bg-[var(--bg-surface)]/95 px-4 py-1.5 text-xs font-semibold text-[var(--brand-text)] shadow-xs transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:scale-105 hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-sm)]">
                <span className="oz-pulse-dot h-2 w-2 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary)]" />
                <ShieldCheck className="h-3.5 w-3.5 transition-transform duration-300 group-hover/pill:rotate-12" />
                Multi-tenant business management platform
              </div>

              <h1 className="oz-animate-in oz-stagger-1 mt-6 text-4xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-5xl lg:text-[56px] lg:leading-[1.08]">
                One Platform.{" "}
                <span className="oz-gradient-text">Every Business.</span>
              </h1>

              <p className="oz-animate-in oz-stagger-2 mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
                Ozorko brings sales, inventory, employees, customers and finance
                into one modular business management platform. Built for
                multi-branch teams with strict tenant isolation and custom
                organization branding.
              </p>

              <div className="oz-animate-in oz-stagger-3 mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                <Link
                  href="/login"
                  className="group/hero1 oz-btn-shine inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 text-sm font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:scale-[1.03] hover:shadow-[var(--shadow-btn-glow)] active:scale-95 shadow-sm"
                >
                  Login to Workspace
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/hero1:translate-x-1.5" />
                </Link>
                <Link
                  href="/demo"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group/hero2 oz-btn-shine inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[var(--brand-border)] bg-[var(--bg-surface)] px-6 text-sm font-semibold text-[var(--brand-text)] hover:border-[var(--brand-primary)] hover:bg-[var(--brand-soft)] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:scale-[1.03] hover:shadow-[var(--shadow-hover)] active:scale-95"
                >
                  <Sparkles className="h-4 w-4 transition-transform duration-300 group-hover/hero2:rotate-12 group-hover/hero2:scale-110" />
                  Explore Demo
                </Link>
                <Link
                  href="/request-access"
                  className="inline-flex h-11 w-full sm:w-auto items-center justify-center rounded-xl px-4 text-sm font-semibold text-[var(--text-secondary)] transition-all duration-200 hover:-translate-y-0.5 hover:text-[var(--brand-text)]"
                >
                  Request Business Access
                </Link>
              </div>
            </div>

            <LandingDashboardPreview />
          </div>
        </section>

        {/* Connected Business Modules */}
        <section id="features" className="py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <Reveal2D className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-text)]">
                Connected Capabilities
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
                Every core workflow, unified under one roof
              </h2>
              <p className="mt-3 text-base text-[var(--text-secondary)]">
                Enable only the operational modules your business uses today and
                expand cleanly as you add branches, departments, and teams.
              </p>
            </Reveal2D>

            <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {CORE_CAPABILITIES.map((cap, idx) => (
                <Reveal2D key={cap.title} delay={idx * 70} className="h-full">
                  <SpotlightSurface
                    magnetic
                    className="group/cap h-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-xs)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-hover)]"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 h-1 origin-left scale-x-0 bg-[linear-gradient(90deg,var(--brand-primary),#10b981)] transition-transform duration-300 group-hover/cap:scale-x-100"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -right-10 -bottom-10 h-36 w-36 rounded-full bg-[var(--brand-soft)] opacity-0 blur-2xl transition-all duration-500 group-hover/cap:scale-150 group-hover/cap:opacity-95"
                    />
                    <div className="relative z-[1] flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/cap:scale-115 group-hover/cap:-rotate-12 group-hover/cap:bg-[var(--brand-primary)] group-hover/cap:text-[var(--brand-primary-fg)] group-hover/cap:shadow-md">
                      <cap.icon className="h-5 w-5" />
                    </div>
                    <h3 className="relative z-[1] mt-4 text-base font-bold text-[var(--text-primary)] transition-colors duration-200 group-hover/cap:text-[var(--brand-text)]">
                      {cap.title}
                    </h3>
                    <p className="relative z-[1] mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {cap.description}
                    </p>
                  </SpotlightSurface>
                </Reveal2D>
              ))}
            </div>

            {/* Modular Architecture Grid */}
            <Reveal2D delay={100}>
              <SpotlightSurface className="oz-card-interactive mt-14 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 sm:p-8">
                <div className="relative z-[1] flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[var(--border-subtle)]">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-text)]">
                      Modular Registry
                    </p>
                    <h3 className="mt-1 text-xl font-bold text-[var(--text-primary)]">
                      Pay for and activate only the modules each organization needs
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-text)] transition-transform duration-200 hover:scale-105">
                    <span className="oz-pulse-dot h-2 w-2 rounded-full bg-[var(--brand-primary)] text-[var(--brand-primary)]" />
                    {MODULE_REGISTRY.length} configurable modules across{" "}
                    {MODULE_GROUPS.length} operational areas
                  </span>
                </div>

                <div className="relative z-[1] mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {MODULE_GROUPS.map((group, gIdx) => {
                    const mods = MODULE_REGISTRY.filter(
                      (m) => m.group === group.id
                    );
                    return (
                      <Reveal2D key={group.id} delay={gIdx * 55}>
                        <div className="group/mgrp h-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:border-[var(--brand-primary)] hover:bg-[var(--bg-surface)] hover:shadow-[var(--shadow-hover)]">
                          <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-text)]">
                            {group.label}
                          </p>
                          <ul className="mt-3 space-y-2">
                            {mods.map((m) => (
                              <li
                                key={m.id}
                                className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] transition-transform duration-200 hover:translate-x-1.5"
                              >
                                <Check className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary)] transition-transform duration-200 group-hover/mgrp:scale-115" />
                                <span>{m.label}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </Reveal2D>
                    );
                  })}
                </div>
              </SpotlightSurface>
            </Reveal2D>
          </div>
        </section>

        {/* Custom Business Branding Section */}
        <section
          id="branding"
          className="relative overflow-hidden border-y border-[var(--border-subtle)] bg-[var(--bg-surface)] py-20 sm:py-24"
        >
          <div
            aria-hidden="true"
            className="oz-blob pointer-events-none absolute -right-24 top-12 h-72 w-72 rounded-full bg-[var(--brand-soft)] blur-3xl"
          />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <Reveal2D direction="left" className="lg:col-span-5">
                <div className="inline-flex items-center gap-2 rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-semibold text-[var(--brand-text)] transition-transform duration-200 hover:scale-105">
                  <Palette className="h-3.5 w-3.5" />
                  Dynamic Organization Branding
                </div>
                <h2 className="mt-4 text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  Your workspace adapts to your business identity
                </h2>
                <p className="mt-3 text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
                  Upload your company logo in Organization Settings. Ozorko
                  automatically extracts dominant brand colors and crafts a
                  balanced, high-contrast theme for buttons, navigation accents,
                  and charts—while keeping light and dark surfaces clean and
                  legible.
                </p>
                <ul className="mt-6 space-y-2.5 text-sm text-[var(--text-secondary)]">
                  {[
                    "Automatic dominant color extraction from your uploaded logo",
                    "Accessible complementary accents for both light and dark modes",
                    "Manual color fine-tuning or instant reset to Ozorko Sea Green",
                    "Persisted per organization without affecting other tenants",
                  ].map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 transition-transform duration-200 hover:translate-x-1.5"
                    >
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </Reveal2D>

              <Reveal2D direction="right" delay={120} className="lg:col-span-7">
                <BrandingShowcaseInteractive />
              </Reveal2D>
            </div>
          </div>
        </section>

        {/* Supported Business Types */}
        <section id="solutions" className="py-20 sm:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <Reveal2D className="mx-auto max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-text)]">
                Built for Real Businesses
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
                Designed around how commerce operates daily
              </h2>
              <p className="mt-3 text-base text-[var(--text-secondary)]">
                Whether you serve diners across branches or manage installment
                plans for electronics, Ozorko configures to fit your model.
              </p>
            </Reveal2D>

            <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {BUSINESS_TYPES.map((biz, idx) => (
                <Reveal2D key={biz.title} delay={idx * 70} className="h-full">
                  <SpotlightSurface
                    magnetic
                    className="group/biz h-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-xs)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-hover)]"
                  >
                    <div className="relative z-[1] flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)] transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/biz:scale-115 group-hover/biz:-rotate-12 group-hover/biz:bg-[var(--brand-primary)] group-hover/biz:text-[var(--brand-primary-fg)] group-hover/biz:shadow-md">
                      <biz.icon className="h-5 w-5" />
                    </div>
                    <h3 className="relative z-[1] mt-4 text-sm font-bold text-[var(--text-primary)] transition-colors group-hover/biz:text-[var(--brand-text)]">
                      {biz.title}
                    </h3>
                    <p className="relative z-[1] mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {biz.description}
                    </p>
                  </SpotlightSurface>
                </Reveal2D>
              ))}
            </div>
          </div>
        </section>

        {/* How Ozorko Works */}
        <section
          id="how-it-works"
          className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-20 sm:py-24"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <Reveal2D className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-text)]">
                How Ozorko Works
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                Structured onboarding with strict tenant isolation
              </h2>
            </Reveal2D>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-6">
              {WORKFLOW_STEPS.map((item, idx) => (
                <Reveal2D key={item.step} delay={idx * 90} className="h-full">
                  <SpotlightSurface
                    magnetic
                    className="group/step h-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-6 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--brand-primary)] hover:bg-[var(--bg-surface)] hover:shadow-[var(--shadow-hover)]"
                  >
                    <span className="relative z-[1] inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-primary)] text-xs font-bold text-[var(--brand-primary-fg)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/step:scale-120 group-hover/step:-rotate-12 shadow-sm">
                      {item.step}
                    </span>
                    <h3 className="relative z-[1] mt-4 text-base font-bold text-[var(--text-primary)] transition-colors group-hover/step:text-[var(--brand-text)]">
                      {item.title}
                    </h3>
                    <p className="relative z-[1] mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {item.description}
                    </p>
                  </SpotlightSurface>
                </Reveal2D>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="py-20">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
            <Reveal2D direction="scale">
              <SpotlightSurface className="group/fcta oz-hero-beam relative overflow-hidden rounded-3xl border border-[var(--brand-border)] bg-[var(--brand-soft)] px-6 py-12 text-center sm:px-12 transition-all duration-300 hover:-translate-y-1.5 hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-hover)]">
                <div
                  aria-hidden="true"
                  className="oz-bg-grid pointer-events-none absolute inset-0 opacity-65"
                />
                <div
                  aria-hidden="true"
                  className="oz-blob pointer-events-none absolute -top-16 -right-16 h-52 w-52 rounded-full bg-[var(--brand-primary)]/20 blur-2xl"
                />
                <div className="relative z-[1] mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--brand-primary)] text-[var(--brand-primary-fg)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/fcta:scale-120 group-hover/fcta:-rotate-12 shadow-md">
                  <Building2 className="h-6 w-6" />
                </div>
                <h2 className="relative z-[1] mt-5 text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                  Ready to bring your business operations into Ozorko?
                </h2>
                <p className="relative z-[1] mx-auto mt-3 max-w-xl text-sm sm:text-base text-[var(--text-secondary)]">
                  Submit a business access request and our platform team will set
                  up your organization workspace, branches, and modules.
                </p>
                <div className="relative z-[1] mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <Link
                    href="/request-access"
                    className="group/bcta oz-btn-shine inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[var(--brand-primary)] px-6 text-sm font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] transition-all duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:scale-[1.03] hover:shadow-[var(--shadow-btn-glow)] active:scale-95 shadow-xs"
                  >
                    Request workspace access
                    <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/bcta:translate-x-1.5" />
                  </Link>
                  <Link
                    href="/login"
                    className="inline-flex h-11 w-full sm:w-auto items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-6 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:bg-[var(--bg-subtle)] transition-all duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-1 hover:scale-[1.03] hover:shadow-sm active:scale-95"
                  >
                    Sign in to existing account
                  </Link>
                </div>
              </SpotlightSurface>
            </Reveal2D>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--border-default)] bg-[var(--bg-surface)] py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <BrandMark name="Ozorko" />
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                One platform. Every business operation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[var(--text-secondary)]">
              <a
                href="#features"
                className="oz-nav-underline hover:text-[var(--text-primary)]"
              >
                Features
              </a>
              <a
                href="#solutions"
                className="oz-nav-underline hover:text-[var(--text-primary)]"
              >
                Solutions
              </a>
              <a
                href="#branding"
                className="oz-nav-underline hover:text-[var(--text-primary)]"
              >
                Custom Branding
              </a>
              <a
                href="#how-it-works"
                className="oz-nav-underline hover:text-[var(--text-primary)]"
              >
                How it works
              </a>
              <Link
                href="/request-access"
                className="oz-nav-underline hover:text-[var(--text-primary)]"
              >
                Request Access
              </Link>
              <Link
                href="/login"
                className="oz-nav-underline hover:text-[var(--text-primary)]"
              >
                Sign In
              </Link>
            </div>
          </div>

          <div className="mt-8 border-t border-[var(--border-subtle)] pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <p>© {new Date().getFullYear()} Ozorko. All rights reserved.</p>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
              <span>Multi-tenant SaaS Business Management Platform</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}