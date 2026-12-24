"use client";

import React from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemeMode } from "@/components/providers/theme-provider";
import { cn } from "@/lib/utils";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { mode, setMode } = useTheme();

  if (compact) {
    const order: ThemeMode[] = ["light", "dark", "system"];
    const next = order[(order.indexOf(mode) + 1) % order.length];
    return (
      <button
        type="button"
        onClick={() => setMode(next)}
        title={`Theme: ${mode} (click to switch to ${next})`}
        aria-label={`Current theme ${mode}. Switch to ${next}`}
        className="group/theme flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-all duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 hover:border-[var(--brand-border)] hover:bg-[var(--bg-subtle)] hover:text-[var(--brand-text)] active:scale-90 cursor-pointer"
      >
        {mode === "light" ? (
          <Sun className="h-4 w-4 transition-transform duration-300 group-hover/theme:rotate-45 group-hover/theme:scale-110" />
        ) : mode === "dark" ? (
          <Moon className="h-4 w-4 transition-transform duration-300 group-hover/theme:-rotate-12 group-hover/theme:scale-110" />
        ) : (
          <Monitor className="h-4 w-4 transition-transform duration-300 group-hover/theme:scale-110" />
        )}
      </button>
    );
  }

  const options: Array<{ value: ThemeMode; label: string; icon: React.ReactNode }> = [
    { value: "light", label: "Light", icon: <Sun className="h-3.5 w-3.5" /> },
    { value: "dark", label: "Dark", icon: <Moon className="h-3.5 w-3.5" /> },
    { value: "system", label: "System", icon: <Monitor className="h-3.5 w-3.5" /> },
  ];

  return (
    <div
      className="inline-flex items-center rounded-xl border border-[var(--border-default)] bg-[var(--bg-subtle)] p-1"
      role="radiogroup"
      aria-label="Theme preference"
    >
      {options.map((opt) => {
        const active = mode === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setMode(opt.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
              active
                ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            )}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
