"use client";

import React, { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Copy,
  Download,
  ExternalLink,
  QrCode,
  Save,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney } from "@/lib/money";

interface DigitalMenuData {
  settings: {
    enabled: boolean;
    publicSlug: string;
    tagline: string;
    welcomeMessage: string;
    visibleCategoryIds: string[];
    visibleProductIds: string[];
    showOutOfStock: boolean;
    allowCustomerNotes: boolean;
    defaultBranchId: string | null;
  };
  categories: Array<{ id: string; name: string }>;
  products: Array<{
    id: string;
    name: string;
    sku: string;
    categoryId: string;
    salePriceMinor: number;
    hasVariations: boolean;
  }>;
  branches: Array<{ id: string; name: string; code: string }>;
  tables: Array<{
    id: string;
    branchId: string;
    tableNumber: string;
    name: string;
  }>;
}

export default function DigitalMenuAdminPage() {
  const { organization, modulePermissions } = useWorkspace();
  const canEdit = Boolean(modulePermissions.digital_menu?.canEdit);

  const [data, setData] = useState<DigitalMenuData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Editable fields
  const [enabled, setEnabled] = useState(false);
  const [tagline, setTagline] = useState("");
  const [welcomeMessage, setWelcomeMessage] = useState("");
  const [visibleCategoryIds, setVisibleCategoryIds] = useState<string[]>([]);
  const [visibleProductIds, setVisibleProductIds] = useState<string[]>([]);
  const [showOutOfStock, setShowOutOfStock] = useState(true);
  const [allowCustomerNotes, setAllowCustomerNotes] = useState(true);
  const [defaultBranchId, setDefaultBranchId] = useState("");

  // Generated QR Data URLs
  const [origin, setOrigin] = useState("");
  const [mainQrUrl, setMainQrUrl] = useState<string>("");
  const [tableQrs, setTableQrs] = useState<Record<string, string>>({});

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/workspace/digital-menu");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load digital menu");
      setData(json);
      setEnabled(json.settings.enabled);
      setTagline(json.settings.tagline || "");
      setWelcomeMessage(json.settings.welcomeMessage || "");
      setVisibleCategoryIds(json.settings.visibleCategoryIds || []);
      setVisibleProductIds(json.settings.visibleProductIds || []);
      setShowOutOfStock(json.settings.showOutOfStock);
      setAllowCustomerNotes(json.settings.allowCustomerNotes);
      setDefaultBranchId(
        json.settings.defaultBranchId || json.branches?.[0]?.id || ""
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const activeBranch = data?.branches.find((b) => b.id === defaultBranchId);
  const baseMenuPath = data
    ? `/menu/${data.settings.publicSlug}${
        activeBranch ? `?branch=${encodeURIComponent(activeBranch.code)}` : ""
      }`
    : "";
  const fullMenuUrl = origin && baseMenuPath ? `${origin}${baseMenuPath}` : "";

  // Generate QR codes whenever URL or tables change
  useEffect(() => {
    if (!fullMenuUrl || !data) return;
    let cancelled = false;

    (async () => {
      try {
        const main = await QRCode.toDataURL(fullMenuUrl, {
          width: 280,
          margin: 2,
          color: { dark: "#172B29", light: "#FFFFFF" },
        });
        if (!cancelled) setMainQrUrl(main);

        const branchTables = data.tables.filter(
          (t) => !defaultBranchId || t.branchId === defaultBranchId
        );
        const map: Record<string, string> = {};
        for (const t of branchTables) {
          const tUrl = `${origin}/menu/${data.settings.publicSlug}?${
            activeBranch
              ? `branch=${encodeURIComponent(activeBranch.code)}&`
              : ""
          }table=${encodeURIComponent(t.tableNumber)}`;
          map[t.id] = await QRCode.toDataURL(tUrl, {
            width: 240,
            margin: 2,
            color: { dark: "#172B29", light: "#FFFFFF" },
          });
        }
        if (!cancelled) setTableQrs(map);
      } catch {
        // ignore QR error
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fullMenuUrl, data, defaultBranchId, origin, activeBranch]);

  function downloadDataUrl(dataUrl: string, filename: string) {
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/workspace/digital-menu", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled,
          tagline: tagline.trim(),
          welcomeMessage: welcomeMessage.trim(),
          visibleCategoryIds,
          visibleProductIds,
          showOutOfStock,
          allowCustomerNotes,
          defaultBranchId: defaultBranchId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save settings");
      toast.success("Digital Menu settings saved.");
      loadSettings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save settings");
    } finally {
      setSaving(false);
    }
  }

  function toggleItem(
    id: string,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  if (loading) return <PageSkeleton />;
  if (error || !data) {
    return (
      <ErrorState
        message={error || "Digital menu unavailable"}
        onRetry={loadSettings}
      />
    );
  }

  const branchTables = data.tables.filter(
    (t) => !defaultBranchId || t.branchId === defaultBranchId
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Digital Menu & QR Ordering"
        description="Configure your public mobile-first menu, download general or table-specific QR codes, and route guest orders into Order Drafts."
        badge={
          <Badge variant={enabled ? "success" : "warning"}>
            {enabled ? "Live & Public" : "Disabled"}
          </Badge>
        }
        actions={
          fullMenuUrl && (
            <a href={fullMenuUrl} target="_blank" rel="noreferrer">
              <Button variant="outline" size="sm">
                Preview Public Menu
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </a>
          )
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Settings Form */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Menu Configuration</CardTitle>
              <CardDescription>
                Choose which categories and products appear publicly. Leave lists empty to include all active items.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveSettings} className="space-y-5">
              <div className="flex items-center justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 py-3">
                <div>
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    Enable Public Digital Menu
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Customers can scan QR codes and submit orders without creating an account
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={enabled}
                  disabled={!canEdit}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[var(--brand-primary)] cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Select
                  label="Default Branch for QR Menu"
                  value={defaultBranchId}
                  onChange={(e) => setDefaultBranchId(e.target.value)}
                >
                  {data.branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </Select>
                <Input
                  label="Public Menu Tagline"
                  placeholder="e.g. Freshly prepared to order"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                />
              </div>

              <Textarea
                label="Welcome Message"
                value={welcomeMessage}
                onChange={(e) => setWelcomeMessage(e.target.value)}
              />

              <div className="flex flex-wrap gap-5 text-xs">
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showOutOfStock}
                    onChange={(e) => setShowOutOfStock(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  Show out-of-stock items as unavailable
                </label>
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowCustomerNotes}
                    onChange={(e) => setAllowCustomerNotes(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  Allow guest special instructions
                </label>
              </div>

              {/* Visible Categories */}
              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  Visible Categories ({visibleCategoryIds.length === 0 ? "All active" : `${visibleCategoryIds.length} selected`})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {data.categories.map((cat) => {
                    const active = visibleCategoryIds.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          toggleItem(
                            cat.id,
                            visibleCategoryIds,
                            setVisibleCategoryIds
                          )
                        }
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                          active
                            ? "border-[var(--brand-primary)] bg-[var(--brand-soft)] text-[var(--brand-text)]"
                            : "border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Visible Products */}
              <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  Visible Products ({visibleProductIds.length === 0 ? "All active" : `${visibleProductIds.length} selected`})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-1">
                  {data.products.map((p) => {
                    const active = visibleProductIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer ${
                          active
                            ? "border-[var(--brand-primary)] bg-[var(--brand-soft)]/50"
                            : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() =>
                              toggleItem(
                                p.id,
                                visibleProductIds,
                                setVisibleProductIds
                              )
                            }
                            className="h-3.5 w-3.5 accent-[var(--brand-primary)]"
                          />
                          <span className="font-semibold truncate">{p.name}</span>
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                          {formatMoney(p.salePriceMinor, organization.currency)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {canEdit && (
                <div className="flex justify-end pt-2">
                  <Button type="submit" loading={saving}>
                    <Save className="h-4 w-4" />
                    Save Menu Settings
                  </Button>
                </div>
              )}
            </form>
          </CardContent>
        </Card>

        {/* General Menu QR Card */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[var(--brand-text)]" />
                General Public Menu QR
              </CardTitle>
              <CardDescription>
                Place at the counter, entrance, or print on flyers
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col items-center text-center space-y-4">
            {mainQrUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={mainQrUrl}
                alt="General Digital Menu QR Code"
                className="h-52 w-52 rounded-2xl border border-[var(--border-default)] bg-white p-2 shadow-xs"
              />
            ) : (
              <div className="h-52 w-52 rounded-2xl bg-[var(--bg-subtle)] animate-pulse" />
            )}

            <div className="w-full rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-mono text-[var(--text-secondary)] truncate">
              {fullMenuUrl}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(fullMenuUrl);
                  toast.success("Public menu URL copied.");
                }}
              >
                <Copy className="h-3.5 w-3.5" />
                Copy Link
              </Button>
              <Button
                size="sm"
                disabled={!mainQrUrl}
                onClick={() =>
                  downloadDataUrl(
                    mainQrUrl,
                    `${data.settings.publicSlug}-menu-qr.png`
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Table-Specific QR Codes */}
      {branchTables.length > 0 && (
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Table-Specific QR Codes ({branchTables.length})</CardTitle>
              <CardDescription>
                Each table QR automatically binds customer orders to that table number in Order Drafts.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {branchTables.map((t) => {
              const tUrl = `${origin}/menu/${data.settings.publicSlug}?${
                activeBranch
                  ? `branch=${encodeURIComponent(activeBranch.code)}&`
                  : ""
              }table=${encodeURIComponent(t.tableNumber)}`;
              const qrSrc = tableQrs[t.id];
              return (
                <div
                  key={t.id}
                  className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3.5 flex flex-col items-center text-center gap-2.5"
                >
                  <Badge variant="brand">
                    {t.name} (#{t.tableNumber})
                  </Badge>
                  {qrSrc ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={qrSrc}
                      alt={`QR for ${t.name}`}
                      className="h-32 w-32 rounded-xl bg-white p-1.5 border border-[var(--border-subtle)]"
                    />
                  ) : (
                    <div className="h-32 w-32 rounded-xl bg-[var(--bg-subtle)] animate-pulse" />
                  )}
                  <div className="flex items-center gap-1.5 w-full justify-center">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!qrSrc}
                      onClick={() =>
                        downloadDataUrl(
                          qrSrc,
                          `${data.settings.publicSlug}-table-${t.tableNumber}.png`
                        )
                      }
                    >
                      <Download className="h-3 w-3" />
                      PNG
                    </Button>
                    <a href={tUrl} target="_blank" rel="noreferrer">
                      <Button variant="ghost" size="icon" title="Open table menu">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </a>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
