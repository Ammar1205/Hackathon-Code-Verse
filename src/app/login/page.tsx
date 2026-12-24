"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Lock,
  Palette,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/ui/brand-mark";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!identifier.trim()) {
      setError("Please enter your username or email address.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          rememberMe,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed. Please check your credentials.");
        return;
      }

      toast.success(`Welcome back, ${data.user.name}.`);
      router.push(data.redirectTo || "/workspace");
      router.refresh();
    } catch {
      setError("Unable to reach server. Please check your connection.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[var(--bg-canvas)]">
      {/* Left Brand Showcase Panel */}
      <div className="relative overflow-hidden hidden lg:flex lg:col-span-5 xl:col-span-6 flex-col justify-between border-r border-[var(--border-subtle)] bg-[linear-gradient(160deg,var(--brand-soft)_0%,var(--bg-surface)_58%)] p-10 xl:p-14">
        <div
          aria-hidden="true"
          className="oz-bg-grid pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="oz-orbit-ring pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full border border-dashed border-[var(--brand-primary)]/18"
        />
        <div
          aria-hidden="true"
          className="oz-blob pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-[var(--brand-primary)]/14 blur-3xl"
        />
        <div className="relative flex items-center justify-between">
          <Link href="/">
            <BrandMark name="Ozorko" size="lg" />
          </Link>
          <ThemeToggle compact />
        </div>

        <div className="relative max-w-lg space-y-6 oz-animate-in">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--brand-border)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-semibold text-[var(--brand-text)]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Role-based multi-tenant access
          </div>
          <h1 className="text-3xl xl:text-4xl font-extrabold tracking-tight text-[var(--text-primary)] leading-tight">
            One platform. Every business operation.
          </h1>
          <p className="text-sm xl:text-base text-[var(--text-secondary)] leading-relaxed">
            Sign in with your organization credentials to access your assigned
            branches, enabled modules, and real-time operational workspace.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            {[
              {
                icon: Building2,
                title: "Isolated Workspaces",
                desc: "Strict organization and branch-level data boundaries.",
              },
              {
                icon: Palette,
                title: "Custom Brand Theme",
                desc: "Your workspace adapts to your organization's logo palette.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="group/ltile rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)]/90 p-4 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 hover:border-[var(--brand-border)] hover:shadow-[var(--shadow-hover)]"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/ltile:scale-110 group-hover/ltile:-rotate-6">
                  <item.icon className="h-4 w-4" />
                </div>
                <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">
                  {item.title}
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          © {new Date().getFullYear()} Ozorko Business Platform
        </p>
      </div>

      {/* Right Sign In Form Panel */}
      <div className="lg:col-span-7 xl:col-span-6 flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between lg:justify-end">
          <Link href="/" className="lg:hidden">
            <BrandMark name="Ozorko" />
          </Link>
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <ThemeToggle compact />
            </div>
            <Link
              href="/request-access"
              className="text-xs font-semibold text-[var(--brand-text)] hover:underline"
            >
              Need an organization account? Request access
            </Link>
          </div>
        </div>

        <div className="mx-auto w-full max-w-md py-10 oz-animate-in oz-stagger-1">
          <div className="oz-card-interactive rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-[var(--shadow-sm)]">
            <div className="mb-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)] mb-4">
                <Lock className="h-5 w-5" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                Sign in to Ozorko
              </h2>
              <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                Enter your username or email and password to continue.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              <Input
                label="Username or Email"
                type="text"
                required
                placeholder="e.g. admin@business.com or username"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                disabled={loading}
              />

              <div className="space-y-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  Password <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-3.5 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand-primary)] focus:ring-2 focus:ring-[var(--brand-primary)]/20 disabled:opacity-60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--border-default)] accent-[var(--brand-primary)]"
                  />
                  Remember me for 30 days
                </label>
              </div>

              <Button
                type="submit"
                size="lg"
                loading={loading}
                className="w-full mt-2"
              >
                Sign in to workspace
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </div>

          <p className="mt-6 text-center text-xs text-[var(--text-muted)]">
            Accounts are issued by your organization admin or the Ozorko
            platform administrator.
          </p>
        </div>

        <div className="text-center lg:text-right text-xs text-[var(--text-muted)]">
          <Link href="/" className="hover:text-[var(--text-primary)]">
            ← Return to Home Page
          </Link>
        </div>
      </div>
    </div>
  );
}
