"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Compass, ChevronLeft, ChevronRight } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useWorkspace } from "@/components/providers/workspace-provider";
import type { ModuleId } from "@/types";

export interface GuidedTourStep {
  id: string;
  title: string;
  valueSummary: string;
  href: string;
  actionLabel: string;
}

/**
 * Pure helper generating only guided tour steps backed by implemented
 * and enabled modules for the current user's workspace.
 */
export function buildTourSteps(effectiveModules: ModuleId[]): GuidedTourStep[] {
  const has = (...ids: ModuleId[]) =>
    ids.some((id) => effectiveModules.includes(id));

  const steps: GuidedTourStep[] = [
    {
      id: "dashboard",
      title: "1. Business Dashboard",
      valueSummary:
        "See real-time branch sales, alerts, and operational KPIs strictly scoped to your enabled modules.",
      href: "/workspace",
      actionLabel: "View Dashboard",
    },
    {
      id: "modules",
      title: "2. Enabled Modules & Isolation",
      valueSummary:
        "Only subscribed modules appear in your workspace navigation, while disabled modules stay blocked on direct URLs.",
      href: "/workspace",
      actionLabel: "Stay on Overview",
    },
  ];

  if (has("pos_terminal")) {
    steps.push({
      id: "pos",
      title: `${steps.length + 1}. POS Checkout`,
      valueSummary:
        "Complete fast counter sales with shift validation, variations, discounts, and printable 80mm/A4 receipts.",
      href: "/workspace/pos",
      actionLabel: "Open POS Terminal",
    });
  }

  if (has("stock_movements", "products")) {
    steps.push({
      id: "inventory",
      title: `${steps.length + 1}. Automatic Inventory Updates`,
      valueSummary:
        "Every finalized sale and confirmed vendor purchase atomically updates branch stock with an immutable movement ledger.",
      href: has("stock_movements")
        ? "/workspace/inventory/movements"
        : "/workspace/inventory/products",
      actionLabel: "Open Inventory",
    });
  }

  if (has("customer_credit", "customers")) {
    steps.push({
      id: "customers",
      title: `${steps.length + 1}. Customer Credit & Installments`,
      valueSummary:
        "Track customer receivable balances, enforce credit limits, and collect repayments without double-counting sales revenue.",
      href: has("customer_credit")
        ? "/workspace/customers/credit"
        : "/workspace/customers",
      actionLabel: "Open Customer Credit",
    });
  }

  if (has("transactions", "reports")) {
    steps.push({
      id: "finance_reports",
      title: `${steps.length + 1}. Finance & Branded Reports`,
      valueSummary:
        "Operational events post balanced double-entry journals into Profit & Loss, Balance Sheet, and branded PDF/Excel reports.",
      href: has("transactions") ? "/workspace/finance" : "/workspace/reports",
      actionLabel: has("transactions") ? "Open Finance" : "Open Reports",
    });
  }

  return steps;
}

export function GuidedTourButton() {
  const router = useRouter();
  const { organization, effectiveModules } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);

  const steps = useMemo(
    () => buildTourSteps(effectiveModules),
    [effectiveModules]
  );

  const current = steps[idx] || steps[0];

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIdx(0);
          setOpen(true);
        }}
        title="Optional guided walkthrough"
        className="inline-flex items-center gap-1.5 h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
      >
        <Compass className="h-3.5 w-3.5 text-[var(--brand-text)]" />
        <span className="hidden md:inline">Tour</span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`Guided Tour — ${organization.name}`}
        description={`Step ${idx + 1} of ${steps.length} • Tailored to your ${effectiveModules.length} enabled module(s)`}
        size="md"
      >
        {current && (
          <div className="space-y-5">
            {/* Step Progress Dots */}
            <div className="flex items-center gap-1.5">
              {steps.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Go to ${s.title}`}
                  onClick={() => setIdx(i)}
                  className={`h-1.5 flex-1 rounded-full transition-colors cursor-pointer ${
                    i <= idx
                      ? "bg-[var(--brand-primary)]"
                      : "bg-[var(--bg-subtle)]"
                  }`}
                />
              ))}
            </div>

            <div className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-soft)]/40 p-5 space-y-2.5">
              <Badge variant="brand">
                Step {idx + 1} of {steps.length}
              </Badge>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {current.title}
              </h3>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {current.valueSummary}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Skip tour
              </button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={idx === 0}
                  onClick={() => setIdx((n) => Math.max(0, n - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Back
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    router.push(current.href);
                    setOpen(false);
                  }}
                >
                  {current.actionLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
                {idx < steps.length - 1 ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIdx((n) => Math.min(steps.length - 1, n + 1))}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setOpen(false)}
                  >
                    Finish
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
