"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  Check,
  Palette,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { DEFAULT_BRANDING, deriveBrandTokens } from "@/config/theme";
import { processLogoFileToDataUrl } from "@/lib/storage";
import { extractPaletteFromLogo } from "@/lib/color-extractor";
import {
  BUSINESS_TYPE_LABELS,
  ORDER_TYPE_LABELS,
  type BusinessType,
  type OrderType,
} from "@/types";

export default function WorkspaceOrganizationPage() {
  const { user, organization, branding, updateBrandingLocally, refreshContext } =
    useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  // Profile form state
  const [name, setName] = useState(organization.name);
  const [businessType, setBusinessType] = useState<BusinessType>(
    organization.businessType as BusinessType
  );
  const [ownerName, setOwnerName] = useState(organization.ownerName);
  const [email, setEmail] = useState(organization.email);
  const [phone, setPhone] = useState(organization.phone);
  const [address, setAddress] = useState(organization.address);
  const [currency, setCurrency] = useState(organization.currency);
  const [timezone, setTimezone] = useState(organization.timezone);
  const [allowedOrderTypes, setAllowedOrderTypes] = useState<OrderType[]>(
    organization.allowedOrderTypes || ["GENERAL_SALE"]
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Branding Studio state
  const [logoUrl, setLogoUrl] = useState<string | null>(branding.logoUrl);
  const [useCustomTheme, setUseCustomTheme] = useState<boolean>(
    branding.useCustomTheme
  );
  const [primaryColor, setPrimaryColor] = useState(branding.primaryColor);
  const [secondaryColor, setSecondaryColor] = useState(branding.secondaryColor);
  const [extractedColors, setExtractedColors] = useState<string[]>(
    branding.extractedColors || []
  );
  const [extracting, setExtracting] = useState(false);
  const [savingBranding, setSavingBranding] = useState(false);
  const [resettingBranding, setResettingBranding] = useState(false);

  const previewTokens = useMemo(
    () =>
      deriveBrandTokens(
        useCustomTheme ? primaryColor : DEFAULT_BRANDING.primaryColor,
        useCustomTheme ? secondaryColor : DEFAULT_BRANDING.secondaryColor
      ),
    [useCustomTheme, primaryColor, secondaryColor]
  );

  if (!isAdmin) {
    return (
      <EmptyState
        icon={<Building2 className="h-5 w-5" />}
        title="Administrator access required"
        description="Only organization administrators can modify business profile and dynamic branding settings."
      />
    );
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/workspace/organization", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          businessType,
          ownerName,
          email,
          phone,
          address,
          currency,
          timezone,
          allowedOrderTypes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save organization");
      toast.success("Organization profile updated.");
      await refreshContext();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save profile");
    } finally {
      setSavingProfile(false);
    }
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
      toast.success(
        "Logo loaded and dominant brand palette extracted. Preview below and click Apply & Save."
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to process logo");
    } finally {
      setExtracting(false);
      e.target.value = "";
    }
  }

  async function reExtractColors() {
    if (!logoUrl) return;
    setExtracting(true);
    try {
      const palette = await extractPaletteFromLogo(logoUrl);
      setExtractedColors(palette.extractedColors);
      setPrimaryColor(palette.primaryColor);
      setSecondaryColor(palette.secondaryColor);
      setUseCustomTheme(true);
      toast.success("Colors re-extracted from logo.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setExtracting(false);
    }
  }

  async function applyAndSaveBranding() {
    setSavingBranding(true);
    try {
      const res = await fetch("/api/workspace/branding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          useCustomTheme,
          logoUrl,
          primaryColor,
          secondaryColor,
          extractedColors,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save branding");
      updateBrandingLocally(json.branding);
      toast.success("Workspace branding saved and applied live.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Branding save failed");
    } finally {
      setSavingBranding(false);
    }
  }

  async function resetToOzorkoDefault() {
    setResettingBranding(true);
    try {
      const res = await fetch("/api/workspace/branding", {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Reset failed");
      setUseCustomTheme(false);
      setPrimaryColor(DEFAULT_BRANDING.primaryColor);
      setSecondaryColor(DEFAULT_BRANDING.secondaryColor);
      updateBrandingLocally(json.branding);
      toast.success("Restored Ozorko default Sea Green theme.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not reset theme");
    } finally {
      setResettingBranding(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organization & Dynamic Branding"
        description="Manage your business identity, regional settings, logo upload, and workspace color theme."
        badge={<Badge variant="brand">{organization.slug}</Badge>}
      />

      {/* Dynamic Organization Branding Studio */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-[var(--brand-text)]" />
              Dynamic Organization Branding Studio
            </CardTitle>
            <CardDescription>
              Upload your logo to automatically generate an accessible brand palette for buttons, active navigation, and charts in both light and dark mode.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={resettingBranding}
              onClick={resetToOzorkoDefault}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to Ozorko Default
            </Button>
            <Button
              size="sm"
              loading={savingBranding}
              onClick={applyAndSaveBranding}
            >
              <Check className="h-3.5 w-3.5" />
              Apply & Save Theme
            </Button>
          </div>
        </CardHeader>

        <CardContent className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Controls */}
          <div className="lg:col-span-6 space-y-5">
            {/* Logo Uploader */}
            <div className="rounded-2xl border border-dashed border-[var(--border-default)] bg-[var(--bg-canvas)] p-5">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoUrl}
                    alt={organization.name}
                    className="h-20 w-20 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] object-contain p-2 shrink-0"
                  />
                ) : (
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
                    <Upload className="h-7 w-7" />
                  </div>
                )}

                <div className="space-y-2 min-w-0">
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      Business Logo
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      PNG, JPG, WebP, or SVG up to 1.5 MB. Stored cleanly in database for deployment portability.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--brand-primary)] px-3 text-xs font-semibold text-[var(--brand-primary-fg)] hover:bg-[var(--brand-primary-hover)] cursor-pointer transition-colors">
                      <Sparkles className="h-3.5 w-3.5" />
                      {extracting ? "Extracting..." : "Upload Logo"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="hidden"
                        onChange={handleLogoUpload}
                      />
                    </label>
                    {logoUrl && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          loading={extracting}
                          onClick={reExtractColors}
                        >
                          Re-extract Palette
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setLogoUrl(null)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          Remove
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Extracted Swatches */}
            {extractedColors.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Extracted Dominant Colors (click to set as primary)
                </p>
                <div className="flex flex-wrap gap-2">
                  {extractedColors.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => {
                        setPrimaryColor(hex);
                        setUseCustomTheme(true);
                      }}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-mono font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] cursor-pointer"
                    >
                      <span
                        className="h-4 w-4 rounded-md border border-black/10"
                        style={{ backgroundColor: hex }}
                      />
                      {hex}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Toggle & Manual Pickers */}
            <div className="flex items-center justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 py-3">
              <div>
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  Apply Custom Organization Theme
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Turn off to keep Ozorko&apos;s default Sea Green (#159A80)
                </p>
              </div>
              <input
                type="checkbox"
                checked={useCustomTheme}
                onChange={(e) => setUseCustomTheme(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand-primary)] cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--border-default)] p-3.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-2">
                  Primary Brand Color
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => {
                      setPrimaryColor(e.target.value.toUpperCase());
                      setUseCustomTheme(true);
                    }}
                    className="h-9 w-11 rounded-lg cursor-pointer border border-[var(--border-default)]"
                  />
                  <input
                    type="text"
                    value={primaryColor}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setPrimaryColor(val);
                      if (/^#[0-9A-F]{6}$/.test(val)) setUseCustomTheme(true);
                    }}
                    className="w-full h-9 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs font-mono font-semibold text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-default)] p-3.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)] block mb-2">
                  Secondary Accent Color
                </label>
                <div className="flex items-center gap-2.5">
                  <input
                    type="color"
                    value={secondaryColor}
                    onChange={(e) => {
                      setSecondaryColor(e.target.value.toUpperCase());
                      setUseCustomTheme(true);
                    }}
                    className="h-9 w-11 rounded-lg cursor-pointer border border-[var(--border-default)]"
                  />
                  <input
                    type="text"
                    value={secondaryColor}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setSecondaryColor(val);
                      if (/^#[0-9A-F]{6}$/.test(val)) setUseCustomTheme(true);
                    }}
                    className="w-full h-9 rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs font-mono font-semibold text-[var(--text-primary)]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Live Workspace Theme Preview (Light + Dark side-by-side) */}
          <div className="lg:col-span-6 space-y-4">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Live Accessible Preview (Light & Dark Mode)
            </p>

            {/* Light Mode Preview */}
            <div className="rounded-2xl border border-[#DCE7E4] bg-[#F7FAF9] p-4 text-[#172B29]">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E9F1EF]">
                <div className="flex items-center gap-2">
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoUrl}
                      alt="Logo preview"
                      className="h-7 w-7 rounded-lg bg-white border border-[#DCE7E4] object-contain p-0.5"
                    />
                  ) : (
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-[11px] font-bold"
                      style={{
                        backgroundColor: previewTokens.primary,
                        color: previewTokens.primaryForeground,
                      }}
                    >
                      {organization.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <span className="text-xs font-bold">{organization.name}</span>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#6F8884]">
                  Light Mode
                </span>
              </div>

              <div className="mt-3 grid grid-cols-12 gap-3">
                <div className="col-span-4 rounded-xl bg-white border border-[#DCE7E4] p-2 space-y-1">
                  <div
                    className="rounded-lg px-2 py-1.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: previewTokens.softAccentLight,
                      color: previewTokens.primaryTextLight,
                    }}
                  >
                    Overview
                  </div>
                  <div className="px-2 py-1 text-[11px] text-[#48615E]">
                    Branches
                  </div>
                  <div className="px-2 py-1 text-[11px] text-[#48615E]">
                    Team
                  </div>
                </div>
                <div className="col-span-8 rounded-xl bg-white border border-[#DCE7E4] p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: previewTokens.softAccentLight,
                        color: previewTokens.primaryTextLight,
                      }}
                    >
                      Brand Accent Pill
                    </span>
                    <span
                      className="rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                      style={{
                        backgroundColor: previewTokens.primary,
                        color: previewTokens.primaryForeground,
                      }}
                    >
                      Primary CTA
                    </span>
                  </div>
                  <div className="flex items-end gap-1.5 h-10 pt-1">
                    {[45, 70, 55, 92, 65].map((h, i) => (
                      <div
                        key={i}
                        className="flex-1 rounded-t"
                        style={{
                          height: `${h}%`,
                          backgroundColor:
                            i === 3
                              ? previewTokens.primary
                              : previewTokens.borderTintLight,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Dark Mode Preview */}
            <div className="rounded-2xl border border-[#1F3431] bg-[#091211] p-4 text-[#EDF5F3]">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#172826]">
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[11px] font-bold"
                    style={{
                      backgroundColor: previewTokens.primaryLight,
                      color: "#071412",
                    }}
                  >
                    {organization.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="text-xs font-bold">{organization.name}</span>
                </div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#76918C]">
                  Dark Mode
                </span>
              </div>

              <div className="mt-3 grid grid-cols-12 gap-3">
                <div className="col-span-4 rounded-xl bg-[#101D1C] border border-[#1F3431] p-2 space-y-1">
                  <div
                    className="rounded-lg px-2 py-1.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: previewTokens.softAccentDark,
                      color: previewTokens.primaryTextDark,
                    }}
                  >
                    Overview
                  </div>
                  <div className="px-2 py-1 text-[11px] text-[#A8C0BC]">
                    Branches
                  </div>
                </div>
                <div className="col-span-8 rounded-xl bg-[#101D1C] border border-[#1F3431] p-3 flex items-center justify-between">
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: previewTokens.softAccentDark,
                      color: previewTokens.primaryTextDark,
                    }}
                  >
                    Accessible Dark Accent
                  </span>
                  <span
                    className="rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                    style={{
                      backgroundColor: previewTokens.primaryLight,
                      color: "#071412",
                    }}
                  >
                    Primary CTA
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Organization Profile Form */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[var(--brand-text)]" />
              Organization Profile
            </CardTitle>
            <CardDescription>
              Keep business contact details, currency, and timezone up to date
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveProfile} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Business Name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Select
                label="Business Type"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value as BusinessType)}
              >
                {(Object.keys(BUSINESS_TYPE_LABELS) as BusinessType[]).map((bt) => (
                  <option key={bt} value={bt}>
                    {BUSINESS_TYPE_LABELS[bt]}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Owner / Contact Name"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
              />
              <Input
                label="Email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Input
                label="Phone"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Input
                label="Head Office Address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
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
            </div>

            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Enabled POS Order Types
              </p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(ORDER_TYPE_LABELS) as OrderType[]).map((ot) => {
                  const active = allowedOrderTypes.includes(ot);
                  return (
                    <button
                      key={ot}
                      type="button"
                      onClick={() => {
                        if (active && allowedOrderTypes.length === 1) return;
                        setAllowedOrderTypes((prev) =>
                          active ? prev.filter((x) => x !== ot) : [...prev, ot]
                        );
                      }}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? "border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]"
                          : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {ORDER_TYPE_LABELS[ot]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" loading={savingProfile}>
                <Save className="h-4 w-4" />
                Save Organization Profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
