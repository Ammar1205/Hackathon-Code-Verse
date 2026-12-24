"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] px-4">
      <div className="max-w-md w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center shadow-sm space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-[var(--text-primary)]">
            Something went wrong
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {error?.message?.includes("Invalid environment")
              ? "Server environment variables (MONGODB_URI / AUTH_SECRET) are not configured. Copy .env.example to .env.local and restart."
              : "An unexpected error occurred while loading this page. Your saved data is safe."}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2 pt-2">
          <Button size="sm" onClick={reset}>
            <RefreshCw className="h-3.5 w-3.5" />
            Try Again
          </Button>
          <Link href="/">
            <Button variant="outline" size="sm">
              Go Home
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
