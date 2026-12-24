"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Send } from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/ui/brand-mark";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { BUSINESS_TYPE_LABELS, type BusinessType, type ModuleId } from "@/types";
import { MODULE_GROUPS, MODULE_REGISTRY } from "@/config/modules";

const SELECTABLE_HIGHLIGHTS: Array<{ id: ModuleId; label: string }> = [
  { id: "pos_terminal", label: "POS Terminal" },
  { id: "order_desk", label: "Order Desk & Menu" },
  { id: "products", label: "Inventory & Products" },
  { id: "customers", label: "Customers & Credit" },
  { id: "installments", label: "Installments" },
  { id: "employees", label: "Employees & Attendance" },
  { id: "my_expenses", label: "Expenses & Approvals" },
  { id: "transactions", label: "Finance & Accounts" },
  { id: "reports", label: "Analytics & Reports" },
];

export default function RequestAccessPage() {
  const [businessName, setBusinessName] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [businessType, setBusinessType] = useState<BusinessType>("RESTAURANT");
  const [branchCount, setBranchCount] = useState("1");
  const [interestedModules, setInterestedModules] = useState<ModuleId[]>([
    "pos_terminal",
    "products",
  ]);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  function toggleModule(id: ModuleId) {
    setInterestedModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/access-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          contactName,
          email,
          phone,
          businessType,
          branchCount: Number(branchCount) || 1,
          interestedModules,
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to submit your request.");
        return;
      }
      setSubmitted(true);
      toast.success("Access request submitted successfully.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <BrandMark name="Ozorko" />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle compact />
            <Link
              href="/login"
              className="text-sm font-semibold text-[var(--brand-text)] hover:underline"
            >
              Sign in
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Ozorko
        </Link>

        {submitted ? (
          <Card>
            <CardContent className="py-12 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h1 className="mt-5 text-2xl font-bold text-[var(--text-primary)]">
                Access request received
              </h1>
              <p className="mx-auto mt-2.5 max-w-md text-sm text-[var(--text-secondary)] leading-relaxed">
                Thank you, <span className="font-semibold">{contactName}</span>.
                Your request for{" "}
                <span className="font-semibold">{businessName}</span> has been
                logged for our platform administration team. Once your
                organization is provisioned, we will provide your workspace
                credentials.
              </p>
              <div className="mt-7 flex items-center justify-center gap-3">
                <Link href="/">
                  <Button variant="outline">Return to Home</Button>
                </Link>
                <Link href="/login">
                  <Button>Go to Sign In</Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-6 sm:p-8">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--brand-text)]">
                  Business Onboarding
                </p>
                <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                  Request access to Ozorko
                </h1>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">
                  Organization workspaces are provisioned by the Ozorko platform
                  team with your required modules and branches. Tell us about
                  your business below.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                {error && (
                  <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300">
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Business Name"
                    required
                    placeholder="e.g. Crescent Kitchen"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                  />
                  <Input
                    label="Owner / Contact Name"
                    required
                    placeholder="Full name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Business Email"
                    type="email"
                    required
                    placeholder="owner@business.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <Input
                    label="Phone Number"
                    type="tel"
                    required
                    placeholder="+92 300 1234567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Select
                    label="Business Type"
                    required
                    value={businessType}
                    onChange={(e) =>
                      setBusinessType(e.target.value as BusinessType)
                    }
                  >
                    {(Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[]).map(
                      (key) => (
                        <option key={key} value={key}>
                          {BUSINESS_TYPE_LABELS[key]}
                        </option>
                      )
                    )}
                  </Select>
                  <Input
                    label="Number of Branches"
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={branchCount}
                    onChange={(e) => setBranchCount(e.target.value)}
                  />
                </div>

                <div>
                  <p className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
                    Modules you are interested in ({MODULE_GROUPS.length} areas,{" "}
                    {MODULE_REGISTRY.length} total available)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SELECTABLE_HIGHLIGHTS.map((mod) => {
                      const active = interestedModules.includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => toggleModule(mod.id)}
                          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? "border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]"
                              : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                          }`}
                        >
                          {mod.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Textarea
                  label="Additional Details (Optional)"
                  placeholder="Tell us about your team size, branch setup, or specific operational requirements..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />

                <div className="flex items-center justify-between gap-4 pt-2">
                  <p className="text-xs text-[var(--text-muted)]">
                    Already have workspace credentials?{" "}
                    <Link
                      href="/login"
                      className="font-semibold text-[var(--brand-text)] hover:underline"
                    >
                      Sign in
                    </Link>
                  </p>
                  <Button type="submit" loading={submitting} size="lg">
                    <Send className="h-4 w-4" />
                    Submit request
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
