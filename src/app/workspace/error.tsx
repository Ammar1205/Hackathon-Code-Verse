"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="py-16 flex items-center justify-center px-4">
      <div className="max-w-md w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-7 text-center shadow-xs space-y-4">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[var(--text-primary)]">
            Workspace view encountered an error
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {error?.message || "Please retry or return to your workspace overview."}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <Button size="sm" onClick={reset}>
            <RefreshCw className="h-3.5 w-3.5" />
            Reload View
          </Button>
          <Link href="/workspace">
            <Button variant="outline" size="sm">
              Overview
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
