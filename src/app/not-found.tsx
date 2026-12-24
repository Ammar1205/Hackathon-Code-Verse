import React from "react";
import Link from "next/link";
import { BrandMark } from "@/components/ui/brand-mark";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] px-4">
      <div className="max-w-md w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center shadow-sm space-y-5">
        <div className="flex justify-center">
          <BrandMark name="Ozorko" subtitle="Business Management" />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-text)]">
            404 — Page Not Found
          </p>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">
            We couldn&apos;t find that page
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            The route may have moved, or you may not have access to this workspace resource.
          </p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <Link href="/">
            <Button variant="outline" size="sm">
              Landing Page
            </Button>
          </Link>
          <Link href="/login">
            <Button size="sm">Sign In</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
