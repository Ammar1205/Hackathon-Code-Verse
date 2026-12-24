import React from "react";
import { cn } from "@/lib/utils";

interface BrandMarkProps {
  name?: string;
  subtitle?: string;
  logoUrl?: string | null;
  collapsed?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function OzorkoLogoIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn(
        "h-8 w-8 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/brand:scale-110 group-hover/brand:-rotate-6",
        className
      )}
      aria-hidden="true"
    >
      <rect
        width="36"
        height="36"
        rx="10"
        fill="var(--brand-primary)"
      />
      <circle
        cx="18"
        cy="18"
        r="8.5"
        stroke="var(--brand-primary-fg)"
        strokeWidth="3.2"
      />
      <circle cx="24.5" cy="11.5" r="2.7" fill="var(--brand-primary-fg)" />
    </svg>
  );
}

export function BrandMark({
  name = "Ozorko",
  subtitle,
  logoUrl,
  collapsed = false,
  size = "md",
  className,
}: BrandMarkProps) {
  const iconSize =
    size === "sm" ? "h-7 w-7" : size === "lg" ? "h-10 w-10" : "h-8 w-8";
  const titleSize =
    size === "sm" ? "text-base" : size === "lg" ? "text-xl" : "text-[17px]";

  return (
    <div className={cn("group/brand flex items-center gap-2.5 min-w-0", className)}>
      {logoUrl ? (
        <div
          className={cn(
            "shrink-0 overflow-hidden rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] flex items-center justify-center p-1 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/brand:scale-110 group-hover/brand:-rotate-3",
            iconSize
          )}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoUrl}
            alt={name}
            className="h-full w-full object-contain"
          />
        </div>
      ) : (
        <OzorkoLogoIcon className={iconSize} />
      )}
      {!collapsed && (
        <div className="min-w-0 leading-tight">
          <p
            className={cn(
              "font-bold tracking-tight text-[var(--text-primary)] truncate transition-colors duration-200 group-hover/brand:text-[var(--brand-text)]",
              titleSize
            )}
          >
            {name}
          </p>
          {subtitle && (
            <p className="text-[11px] font-medium text-[var(--text-muted)] truncate">
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
}