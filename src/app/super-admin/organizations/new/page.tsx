"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Palette,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/states";
import { ModuleIcon } from "@/components/ui/module-icon";
import {
  ADMIN_CORE_MODULES,
  getModulesByGroup,
  MODULE_PRESETS,
} from "@/config/modules";
import { DEFAULT_BRANDING } from "@/config/theme";
import { processLogoFileToDataUrl } from "@/lib/storage";
import { extractPaletteFromLogo } from "@/lib/color-extractor";
import { cn, slugify } from "@/lib/utils";
import {
  BUSINESS_TYPE_LABELS,
  type BusinessType,
  type ModuleId,
} from "@/types";

const STEPS = [
  { id: 1, label: "Business Details", icon: Building2 },
  { id: 2, label: "Admin Account", icon: UserPlus },
  { id: 3, label: "Module Selection", icon: ShieldCheck },
  { id: 4, label: "Branding & Confirm", icon: Palette },
];

function NewOrganizationWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);

  // Step 1
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [businessType, setBusinessType] = useState<BusinessType>("RESTAURANT");
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [currency, setCurrency] = useState("PKR");
  const [timezone, setTimezone] = useState("Asia/Karachi");
  const [defaultBranchName, setDefaultBranchName] = useState("Main Branch");
  const [defaultBranchCode, setDefaultBranchCode] = useState("MAIN");

  // Step 2
  const [adminName, setAdminName] = useState("");
  const [adminUsername, setAdminUsername] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  // Step 3
  const [enabledModules, setEnabledModules] = useState<ModuleId[]>(
    MODULE_PRESETS.pos_inventory.modules
  );

  // Step 4
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [useCustomTheme, setUseCustomTheme] = useState(false);
  const [primaryColor, setPrimaryColor] = useState(DEFAULT_BRANDING.primaryColor);
  const [secondaryColor, setSecondaryColor] = useState(
    DEFAULT_BRANDING.secondaryColor
  );
  const [extractedColors, setExtractedColors] = useState<string[]>([]);
  const [extracting, setExtracting] = useState(false);

  // Pre-fill from an Access Request if linked
  useEffect(() => {
    const qName = searchParams.get("businessName");
    const qOwner = searchParams.get("contactName");
    const qEmail = searchParams.get("email");
    const qPhone = searchParams.get("phone");
    const qType = searchParams.get("businessType") as BusinessType | null;

    if (qName) {
      setName(qName);
      setSlug(slugify(qName));
    }
    if (qOwner) {
      setOwnerName(qOwner);
      setAdminName(qOwner);
    }
    if (qEmail) {
      setEmail(qEmail);
      setAdminEmail(qEmail);
      setAdminUsername(qEmail.split("@")[0].replace(/[^a-zA-Z0-9._-]/g, ""));
    }
    if (qPhone) setPhone(qPhone);
    if (qType && qType in BUSINESS_TYPE_LABELS) setBusinessType(qType);
  }, [searchParams]);

  function handleNameChange(val: string) {
    setName(val);
    if (!slugTouched) {
      setSlug(slugify(val));
    }
  }

  function generatePassword() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#";
    let pwd = "Oz";
    for (let i = 0; i < 10; i++) {
      pwd += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setAdminPassword(pwd);
  }

  function toggleModule(id: ModuleId) {
    if (ADMIN_CORE_MODULES.includes(id)) return; // Core admin modules always stay enabled
    setEnabledModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtracting(true);
    try {
      const dataUrl = await processLogoFileToDataUrl(file);
      setLogoUrl(dataUrl);
      const palette = await extractPaletteFromLogo(dataUrl);
      setExtractedColors(palette.extractedColors);
      setPrimaryColor(palette.primaryColor);
      setSecondaryColor(palette.secondaryColor);
      setUseCustomTheme(true);
      toast.success("Logo uploaded and brand colors extracted.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Logo processing failed.");
    } finally {
      setExtracting(false);
    }
  }

  function validateStep(current: number): boolean {
    if (current === 1) {
      if (name.trim().length < 2) {
        toast.error("Business name is required.");
        return false;
      }
      if (!/^[a-z0-9-]+$/.test(slug.trim())) {
        toast.error("Organization code must use lowercase letters, numbers, and hyphens.");
        return false;
      }
      if (!ownerName.trim() || !email.trim() || !phone.trim()) {
        toast.error("Owner name, business email, and phone are required.");
        return false;
      }
    }
    if (current === 2) {
      if (!adminName.trim() || adminUsername.trim().length < 3) {
        toast.error("Admin name and username (min 3 chars) are required.");
        return false;
      }
      if (!adminEmail.includes("@")) {
        toast.error("Enter a valid admin email.");
        return false;
      }
      if (adminPassword.length < 8) {
        toast.error("Admin password must be at least 8 characters.");
        return false;
      }
    }
    if (current === 3 && enabledModules.length === 0) {
      toast.error("Select at least one module.");
      return false;
    }
    return true;
  }

  function nextStep() {
    if (validateStep(step)) {
      if (step === 1 && !adminName && ownerName) setAdminName(ownerName);
      if (step === 1 && !adminEmail && email) setAdminEmail(email);
      if (step === 1 && !adminUsername && slug) setAdminUsername(`${slug}.admin`);
      setStep((s) => Math.min(4, s + 1));
    }
  }

  async function handleCreate() {
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/super-admin/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
          businessType,
          ownerName: ownerName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          address: address.trim(),
          currency,
          timezone,
          defaultBranchName: defaultBranchName.trim() || "Main Branch",
          defaultBranchCode: defaultBranchCode.trim() || "MAIN",
          adminName: adminName.trim(),
          adminUsername: adminUsername.trim(),
          adminEmail: adminEmail.trim(),
          adminPassword,
          enabledModules,
          logoUrl,
          useCustomTheme,
          primaryColor,
          secondaryColor,
          extractedColors,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Could not create organization.");
        return;
      }
      toast.success(`Organization "${name}" created with admin "${adminUsername}".`);
      router.push(`/super-admin/organizations/${json.organizationId}`);
    } catch {
      toast.error("Network error while creating organization.");
    } finally {
      setSubmitting(false);
    }
  }

  const groupedModules = getModulesByGroup();

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <Link
          href="/super-admin/organizations"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Organizations
        </Link>
        <PageHeader
          title="Create New Organization"
          description="Set up a multi-tenant workspace, initial admin credentials, enabled modules, and branding."
        />
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {STEPS.map((s) => {
          const done = step > s.id;
          const active = step === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                if (s.id < step) setStep(s.id);
              }}
              className={cn(
                "flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all",
                active
                  ? "border-[var(--brand-primary)] bg-[var(--brand-soft)]"
                  : done
                  ? "border-[var(--border-default)] bg-[var(--bg-surface)] cursor-pointer"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 opacity-65"
              )}
            >
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold",
                  active || done
                    ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                    : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                )}
              >
                {done ? <Check className="h-4 w-4" /> : s.id}
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                  Step {s.id}
                </p>
                <p className="text-xs font-bold text-[var(--text-primary)] truncate">
                  {s.label}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      <Card>
        <CardContent className="p-6 sm:p-8">
          {/* STEP 1 */}
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Business Details
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Basic organization profile and initial primary branch configuration.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Business Name"
                  required
                  placeholder="e.g. Spice Route Bistro"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                />
                <Input
                  label="Organization Code (Slug)"
                  required
                  placeholder="spice-route-bistro"
                  hint="Unique URL-safe identifier (lowercase, numbers, hyphens)"
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value.toLowerCase());
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="Business Type"
                  required
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value as BusinessType)}
                >
                  {(Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[]).map((bt) => (
                    <option key={bt} value={bt}>
                      {BUSINESS_TYPE_LABELS[bt]}
                    </option>
                  ))}
                </Select>
                <Input
                  label="Owner / Contact Name"
                  required
                  placeholder="e.g. Salman Siddiqui"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Business Email"
                  type="email"
                  required
                  placeholder="contact@business.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <Input
                  label="Phone Number"
                  required
                  placeholder="+92 300 0000000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <Input
                label="Business Address"
                placeholder="Street address, city"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2 border-t border-[var(--border-subtle)]">
                <Input
                  label="Currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                />
                <Input
                  label="Timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                />
                <Input
                  label="Primary Branch Name"
                  value={defaultBranchName}
                  onChange={(e) => setDefaultBranchName(e.target.value)}
                />
                <Input
                  label="Primary Branch Code"
                  value={defaultBranchCode}
                  onChange={(e) =>
                    setDefaultBranchCode(e.target.value.toUpperCase())
                  }
                />
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {step === 2 && (
            <div className="space-y-5 max-w-xl">
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Organization Admin Account
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Create the primary owner login. They will manage branches, departments, branding, and team access for this organization only.
                </p>
              </div>

              <Input
                label="Admin Full Name"
                required
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
              />
              <Input
                label="Login Username"
                required
                placeholder="e.g. spiceroute.admin"
                value={adminUsername}
                onChange={(e) => setAdminUsername(e.target.value)}
              />
              <Input
                label="Admin Email"
                type="email"
                required
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
              />
              <div className="space-y-1.5">
                <div className="flex items-end gap-2">
                  <Input
                    label="Initial Password"
                    type="text"
                    required
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={generatePassword}
                    className="shrink-0"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Generate
                  </Button>
                </div>
                <p className="text-xs text-[var(--text-muted)]">
                  Share these credentials securely with the business owner. They can change the password after sign in.
                </p>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[var(--text-primary)]">
                    Module Selection
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Choose which business modules are enabled for this organization. Core Administration remains enabled for the organization admin.
                  </p>
                </div>
                <Badge variant="brand">
                  {enabledModules.length} modules selected
                </Badge>
              </div>

              {/* Quick Presets */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {Object.entries(MODULE_PRESETS).map(([key, preset]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setEnabledModules([...preset.modules])}
                    className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5 text-left hover:border-[var(--brand-primary)] transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-bold text-[var(--text-primary)]">
                      {preset.label}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                      {preset.description}
                    </p>
                  </button>
                ))}
              </div>

              <div className="space-y-5">
                {groupedModules.map((group) => (
                  <div
                    key={group.id}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-4"
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-text)] mb-3">
                      {group.label}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {group.modules.map((mod) => {
                        const checked = enabledModules.includes(mod.id);
                        const locked = ADMIN_CORE_MODULES.includes(mod.id);
                        return (
                          <label
                            key={mod.id}
                            className={cn(
                              "flex items-start gap-2.5 rounded-xl border p-3 transition-colors",
                              checked
                                ? "border-[var(--brand-primary)] bg-[var(--brand-soft)]/50"
                                : "border-[var(--border-default)] bg-[var(--bg-surface)]",
                              locked ? "opacity-80 cursor-not-allowed" : "cursor-pointer"
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={locked}
                              onChange={() => toggleModule(mod.id)}
                              className="mt-0.5 h-4 w-4 accent-[var(--brand-primary)]"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <ModuleIcon
                                  name={mod.icon}
                                  className="h-3.5 w-3.5 text-[var(--brand-text)] shrink-0"
                                />
                                <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                  {mod.label}
                                </span>
                              </div>
                              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                                {mod.description}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STEP 4 */}
          {step === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-[var(--text-primary)]">
                  Branding & Final Confirmation
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Optionally upload the business logo to extract brand colors, or leave on Ozorko Sea Green default.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 space-y-4">
                  <div className="rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-canvas)] p-5">
                    <div className="flex items-center gap-4">
                      {logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={logoUrl}
                          alt="Organization logo preview"
                          className="h-16 w-16 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] object-contain p-2"
                        />
                      ) : (
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
                          <Upload className="h-6 w-6" />
                        </div>
                      )}
                      <div>
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          Business Logo (Optional)
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          PNG, JPG, WebP, or SVG up to 1.5 MB
                        </p>
                        <label className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer">
                          <Sparkles className="h-3.5 w-3.5 text-[var(--brand-primary)]" />
                          {extracting ? "Extracting palette..." : "Upload & Extract Colors"}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            className="hidden"
                            onChange={handleLogoUpload}
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-[var(--border-default)] p-3.5">
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        Enable Custom Brand Theme
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Applies primary & secondary colors to the organization workspace
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={useCustomTheme}
                      onChange={(e) => setUseCustomTheme(e.target.checked)}
                      className="h-4 w-4 accent-[var(--brand-primary)]"
                    />
                  </div>

                  {useCustomTheme && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl border border-[var(--border-default)] p-3">
                        <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1.5">
                          Primary Color
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={primaryColor}
                            onChange={(e) => setPrimaryColor(e.target.value)}
                            className="h-8 w-10 rounded cursor-pointer border-0"
                          />
                          <span className="text-xs font-mono font-semibold">
                            {primaryColor}
                          </span>
                        </div>
                      </div>
                      <div className="rounded-xl border border-[var(--border-default)] p-3">
                        <label className="text-[11px] font-semibold text-[var(--text-muted)] block mb-1.5">
                          Secondary Color
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={secondaryColor}
                            onChange={(e) => setSecondaryColor(e.target.value)}
                            className="h-8 w-10 rounded cursor-pointer border-0"
                          />
                          <span className="text-xs font-mono font-semibold">
                            {secondaryColor}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Confirmation Summary */}
                <div className="lg:col-span-6 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-5 space-y-3 text-xs">
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    Provisioning Summary
                  </p>
                  <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">Organization</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {name} ({slug})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">Business Type</span>
                      <span className="font-semibold">
                        {BUSINESS_TYPE_LABELS[businessType]}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">Primary Branch</span>
                      <span className="font-semibold">
                        {defaultBranchName} ({defaultBranchCode})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">Admin Login</span>
                      <span className="font-semibold">
                        {adminUsername} ({adminEmail})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">Enabled Modules</span>
                      <Badge variant="brand">{enabledModules.length} modules</Badge>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-[var(--text-muted)]">Theme</span>
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{
                            backgroundColor: useCustomTheme
                              ? primaryColor
                              : DEFAULT_BRANDING.primaryColor,
                          }}
                        />
                        {useCustomTheme ? primaryColor : "Ozorko Default"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-8 flex items-center justify-between border-t border-[var(--border-subtle)] pt-5">
            <Button
              variant="outline"
              disabled={step === 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              <ArrowLeft className="h-4 w-4" />
              Previous
            </Button>

            {step < 4 ? (
              <Button onClick={nextStep}>
                Continue
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={handleCreate} loading={submitting}>
                <Check className="h-4 w-4" />
                Provision Organization
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function NewOrganizationPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-[var(--text-muted)]">Loading wizard...</div>}>
      <NewOrganizationWizardContent />
    </Suspense>
  );
}
