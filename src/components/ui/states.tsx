"use client";

import React, { useRef } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function PageHeader({
  title,
  description,
  actions,
  badge,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  badge?: React.ReactNode;
}) {
  return (
    <div className="oz-animate-in flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
      <div className="min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {actions}
        </div>
      )}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sublabel,
  icon,
  accent = false,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      className="group/stat oz-animate-in oz-spotlight relative overflow-hidden rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-xs)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-2 hover:scale-[1.01] hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-hover)]"
    >
      {/* 2D radial corner bloom on hover */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-[var(--brand-soft)] opacity-0 blur-2xl transition-all duration-500 group-hover/stat:scale-150 group-hover/stat:opacity-95"
      />
      {/* Animated bottom gradient sweep bar */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1 origin-left scale-x-0 bg-[linear-gradient(90deg,var(--brand-primary),#10b981)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/stat:scale-x-100"
      />
      <div className="relative z-[1] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] transition-colors duration-200 group-hover/stat:text-[var(--brand-text)]">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] origin-left group-hover/stat:scale-[1.04]">
            {value}
          </p>
          {sublabel && (
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {sublabel}
            </p>
          )}
        </div>
        <div
          className={cn(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/stat:scale-115 group-hover/stat:-rotate-12 group-hover/stat:shadow-md",
            accent
              ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
              : "bg-[var(--brand-soft)] text-[var(--brand-text)] group-hover/stat:bg-[var(--brand-primary)] group-hover/stat:text-[var(--brand-primary-fg)]"
          )}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "group/empty oz-animate-in flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-subtle)]/40 transition-all duration-300 hover:-translate-y-1 hover:border-[var(--brand-primary)] hover:bg-[var(--bg-subtle)]/75 hover:shadow-[var(--shadow-sm)]",
        compact ? "px-4 py-7" : "px-6 py-12"
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)] mb-3 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/empty:-translate-y-1.5 group-hover/empty:scale-115 group-hover/empty:-rotate-6 group-hover/empty:bg-[var(--brand-primary)] group-hover/empty:text-[var(--brand-primary-fg)]">
        {icon}
      </div>
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
        {title}
      </h3>
      <p className="mt-1 max-w-sm text-xs text-[var(--text-muted)] leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Unable to load data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="oz-animate-in flex flex-col items-center justify-center text-center rounded-2xl border border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20 px-6 py-10">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400 mb-3">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
        {title}
      </h3>
      <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">
        {message}
      </p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-4">
          <RefreshCw className="h-3.5 w-3.5" />
          Try again
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "oz-skeleton-shimmer rounded-xl bg-[var(--bg-subtle)]",
        className
      )}
    />
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-6 oz-animate-in">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <Skeleton className="h-7 w-52" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-10 w-36" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((n) => (
          <Skeleton key={n} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}