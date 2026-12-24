import React from "react";
import { cn } from "@/lib/utils";

type BadgeVariant =
  | "default"
  | "neutral"
  | "brand"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "outline";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantClasses: Record<BadgeVariant, string> = {
  default:
    "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-transparent",
  neutral:
    "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-transparent",
  brand:
    "bg-[var(--brand-soft)] text-[var(--brand-text)] border-[var(--brand-border)]",
  success:
    "bg-[var(--status-success-bg)] text-[var(--status-success-text)] border-transparent",
  warning:
    "bg-[var(--status-warning-bg)] text-[var(--status-warning-text)] border-transparent",
  danger:
    "bg-[var(--status-danger-bg)] text-[var(--status-danger-text)] border-transparent",
  info: "bg-[var(--status-info-bg)] text-[var(--status-info-text)] border-transparent",
  outline:
    "bg-transparent text-[var(--text-secondary)] border-[var(--border-default)]",
};

export function Badge({
  variant = "default",
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap transition-transform duration-200 hover:scale-[1.04]",
        variantClasses[variant],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toUpperCase();
  if (normalized === "ACTIVE" || normalized === "APPROVED") {
    return (
      <Badge variant="success">
        <span className="oz-pulse-dot h-1.5 w-1.5 rounded-full bg-current" />
        {normalized === "ACTIVE" ? "Active" : "Approved"}
      </Badge>
    );
  }
  if (normalized === "PENDING") {
    return (
      <Badge variant="warning">
        <span className="oz-pulse-dot h-1.5 w-1.5 rounded-full bg-current" />
        Pending
      </Badge>
    );
  }
  if (normalized === "CONTACTED") {
    return (
      <Badge variant="info">
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        Contacted
      </Badge>
    );
  }
  if (normalized === "REJECTED" || normalized === "INACTIVE") {
    return (
      <Badge variant="danger">
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        {normalized === "INACTIVE" ? "Inactive" : "Rejected"}
      </Badge>
    );
  }
  return <Badge>{status}</Badge>;
}