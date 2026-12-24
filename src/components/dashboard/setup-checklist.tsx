"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { ModuleId } from "@/types";

interface SetupStep {
  id: string;
  label: string;
  href: string;
  done: boolean;
  requiredModule?: ModuleId;
}

export function FirstUseSetupChecklist({
  organizationName,
  effectiveModules,
  hasBranding,
  branchesCount,
  teamMembersCount,
  productsCount,
  activeShiftsCount,
  totalOrdersCount,
}: {
  organizationName: string;
  effectiveModules: ModuleId[];
  hasBranding: boolean;
  branchesCount: number;
  teamMembersCount: number;
  productsCount: number;
  activeShiftsCount: number;
  totalOrdersCount: number;
}) {
  const [dismissed, setDismissed] = useState(false);

  const allSteps: SetupStep[] = [
    {
      id: "branding",
      label: "Configure organization logo & brand colors",
      href: "/workspace/organization",
      done: hasBranding,
      requiredModule: "organization",
    },
    {
      id: "branch",
      label: "Review or create a store branch",
      href: "/workspace/branches",
      done: branchesCount > 0,
      requiredModule: "branches",
    },
    {
      id: "team",
      label: "Add team members with scoped module access",
      href: "/workspace/team",
      done: teamMembersCount > 1,
      requiredModule: "team_management",
    },
    {
      id: "products",
      label: "Add products and initial branch inventory",
      href: "/workspace/inventory/products",
      done: productsCount > 0,
      requiredModule: "products",
    },
    {
      id: "shift",
      label: "Open an active POS shift for your branch",
      href: "/workspace/shifts",
      done: activeShiftsCount > 0 || totalOrdersCount > 0,
      requiredModule: "shift_management",
    },
    {
      id: "sale",
      label: "Complete your first POS checkout",
      href: "/workspace/pos",
      done: totalOrdersCount > 0,
      requiredModule: "pos_terminal",
    },
  ];

  const steps = allSteps.filter(
    (s) => !s.requiredModule || effectiveModules.includes(s.requiredModule)
  );
  const completedCount = steps.filter((s) => s.done).length;

  // Hide automatically once dismissed or once the organization has already completed setup
  if (dismissed || steps.length === 0 || completedCount === steps.length) {
    return null;
  }

  return (
    <Card className="p-5 border-[var(--brand-border)] bg-[var(--bg-surface)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="brand">
              {completedCount}/{steps.length} complete
            </Badge>
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Get Started with {organizationName}
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Follow these quick steps to launch live operations in your workspace.
          </p>
        </div>
        <button
          type="button"
          aria-label="Dismiss setup checklist"
          onClick={() => setDismissed(true)}
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {steps.map((step) => (
          <Link
            key={step.id}
            href={step.href}
            className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs transition-colors ${
              step.done
                ? "border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 text-[var(--text-secondary)]"
                : "border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {step.done ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              ) : (
                <Circle className="h-4 w-4 text-[var(--text-muted)] shrink-0" />
              )}
              <span
                className={`truncate font-medium ${
                  step.done ? "line-through opacity-75" : ""
                }`}
              >
                {step.label}
              </span>
            </div>
            {!step.done && (
              <ArrowRight className="h-3.5 w-3.5 text-[var(--brand-text)] shrink-0" />
            )}
          </Link>
        ))}
      </div>
    </Card>
  );
}
