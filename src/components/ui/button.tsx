"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg" | "icon";
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
      primary:
        "oz-btn-shine bg-[var(--brand-primary)] text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] shadow-xs hover:shadow-[var(--shadow-btn-glow)] border border-transparent",
      secondary:
        "oz-btn-shine bg-[var(--brand-soft)] text-[var(--brand-text)] hover:brightness-95 dark:hover:brightness-110 hover:shadow-[var(--shadow-sm)] border border-[var(--brand-border)]",
      outline:
        "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-default)] hover:border-[var(--brand-primary)] hover:bg-[var(--bg-subtle)] hover:shadow-[var(--shadow-sm)]",
      ghost:
        "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--brand-soft)]/60 hover:text-[var(--brand-text)] border border-transparent",
      danger:
        "oz-btn-shine bg-[#DC2626] text-white hover:bg-[#B91C1C] shadow-xs hover:shadow-[0_10px_24px_-6px_rgba(220,38,38,0.5)] border border-transparent",
    };

    const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
      sm: "h-8 px-3 text-xs rounded-lg gap-1.5",
      md: "h-10 px-4 text-sm rounded-xl gap-2",
      lg: "h-11 px-5 text-sm rounded-xl gap-2",
      icon: "h-9 w-9 rounded-xl p-0",
    };

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cn(
          "group/btn inline-flex items-center justify-center font-semibold transition-all duration-250 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:scale-[1.02] active:translate-y-0 active:scale-[0.96] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] disabled:opacity-55 disabled:pointer-events-none [&_svg]:transition-transform [&_svg]:duration-250 hover:[&_svg:last-child]:translate-x-1",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";