"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/input";
import { BrandMark } from "@/components/ui/brand-mark";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useTheme } from "@/components/providers/theme-provider";
import { formatMoney } from "@/lib/money";
import type { BrandingPalette } from "@/types";

interface PublicVariation {
  id: string;
  name: string;
  salePriceMinor: number;
  unitSymbol: string;
  available: boolean;
  stock: number;
}

interface PublicProduct {
  id: string;
  name: string;
  categoryId: string;
  description: string;
  imageUrl: string | null;
  hasVariations: boolean;
  salePriceMinor: number;
  unitSymbol: string;
  available: boolean;
  stock: number;
  variations: PublicVariation[];
}

interface PublicMenuResponse {
  organization: {
    name: string;
    slug: string;
    currency: string;
    phone: string;
    address: string;
    logoUrl: string | null;
  };
  branding: BrandingPalette;
  menuSettings: {
    tagline: string;
    welcomeMessage: string;
    allowCustomerNotes: boolean;
  };
  branch: { name: string; code: string } | null;
  table: { tableNumber: string; name: string } | null;
  categories: Array<{ id: string; name: string; description: string }>;
  products: PublicProduct[];
}

interface GuestCartItem {
  key: string;
  productId: string;
  productName: string;
  variationId: string | null;
  variationName: string | null;
  unitPriceMinor: number;
  quantity: number;
  maxStock: number;
}

function makeKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `qr-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function PublicMenuContent() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const slug = params.slug;
  const tableParam = searchParams.get("table");
  const branchParam = searchParams.get("branch");
  const { setBranding } = useTheme();

  const [menu, setMenu] = useState<PublicMenuResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("ALL");
  const [cart, setCart] = useState<GuestCartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [customerNotes, setCustomerNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => makeKey());

  const [varProduct, setVarProduct] = useState<PublicProduct | null>(null);
  const [chosenVarId, setChosenVarId] = useState("");
  const [varQty, setVarQty] = useState("1");

  const [confirmation, setConfirmation] = useState<{
    referenceNumber: string;
    mode: string;
    subtotalMinor: number;
    tableNumber: string | null;
  } | null>(null);

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (tableParam) qs.set("table", tableParam);
      if (branchParam) qs.set("branch", branchParam);
      const res = await fetch(
        `/api/public/menu/${encodeURIComponent(slug)}?${qs.toString()}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Menu unavailable");
      setMenu(json);
      setBranding(json.branding);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load menu");
    } finally {
      setLoading(false);
    }
  }, [slug, tableParam, branchParam, setBranding]);

  useEffect(() => {
    loadMenu();
    return () => setBranding(null);
  }, [loadMenu, setBranding]);

  function addItem(item: Omit<GuestCartItem, "key">) {
    const key = `${item.productId}::${item.variationId || "SIMPLE"}`;
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      const nextQty = (existing?.quantity ?? 0) + item.quantity;
      if (nextQty > item.maxStock) {
        toast.error(`Only ${item.maxStock} available right now.`);
        return prev;
      }
      if (existing) {
        return prev.map((c) => (c.key === key ? { ...c, quantity: nextQty } : c));
      }
      return [...prev, { ...item, key }];
    });
    toast.success(`Added ${item.productName} to your order.`);
  }

  function handleProductTap(p: PublicProduct) {
    if (!p.available) return;
    if (p.hasVariations) {
      const firstAvail = p.variations.find((v) => v.available) || p.variations[0];
      setVarProduct(p);
      setChosenVarId(firstAvail?.id || "");
      setVarQty("1");
      return;
    }
    addItem({
      productId: p.id,
      productName: p.name,
      variationId: null,
      variationName: null,
      unitPriceMinor: p.salePriceMinor,
      quantity: 1,
      maxStock: p.stock,
    });
  }

  function confirmVariation() {
    if (!varProduct) return;
    const v = varProduct.variations.find((item) => item.id === chosenVarId);
    if (!v || !v.available) return;
    addItem({
      productId: varProduct.id,
      productName: varProduct.name,
      variationId: v.id,
      variationName: v.name,
      unitPriceMinor: v.salePriceMinor,
      quantity: Math.max(1, parseInt(varQty, 10) || 1),
      maxStock: v.stock,
    });
    setVarProduct(null);
  }

  function updateQty(key: string, nextQty: number) {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.key !== key));
      return;
    }
    setCart((prev) =>
      prev.map((c) =>
        c.key === key ? { ...c, quantity: Math.min(c.maxStock, nextQty) } : c
      )
    );
  }

  const totalItems = cart.reduce((s, i) => s + i.quantity, 0);
  const subtotalMinor = cart.reduce(
    (s, i) => s + i.unitPriceMinor * i.quantity,
    0
  );

  const filteredProducts = useMemo(() => {
    if (!menu) return [];
    const q = search.trim().toLowerCase();
    return menu.products.filter((p) => {
      if (categoryId !== "ALL" && p.categoryId !== categoryId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [menu, categoryId, search]);

  async function placeOrder() {
    if (!menu || cart.length === 0) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/public/menu/${encodeURIComponent(slug)}/orders`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            idempotencyKey,
            tableNumber: menu.table?.tableNumber || tableParam || null,
            branchCode: menu.branch?.code || branchParam || null,
            customerNotes: customerNotes.trim(),
            items: cart.map((c) => ({
              productId: c.productId,
              variationId: c.variationId,
              quantity: c.quantity,
            })),
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not submit order");

      setConfirmation(json);
      setCart([]);
      setCustomerNotes("");
      setCartOpen(false);
      setIdempotencyKey(makeKey());
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Order failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6 text-sm text-[var(--text-muted)]">
        Loading digital menu...
      </div>
    );
  }

  if (error || !menu) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
          <Package className="h-8 w-8 mx-auto text-[var(--text-muted)]" />
          <h1 className="text-lg font-bold text-[var(--text-primary)]">
            Menu Unavailable
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {error || "This public menu is not currently active."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] pb-24">
      {/* Sticky Brand Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="mx-auto max-w-3xl px-4 py-3 flex items-center justify-between gap-3">
          <BrandMark
            name={menu.organization.name}
            subtitle={menu.menuSettings.tagline || menu.branch?.name}
            logoUrl={menu.organization.logoUrl}
          />
          <div className="flex items-center gap-2">
            {menu.table && (
              <Badge variant="brand">
                {menu.table.name} (#{menu.table.tableNumber})
              </Badge>
            )}
            <ThemeToggle compact />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5 space-y-4">
        {confirmation && (
          <div className="rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-soft)] p-5 space-y-2">
            <div className="flex items-center gap-2 text-[var(--brand-text)]">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <h2 className="text-base font-bold">
                Order Sent to Staff — {confirmation.referenceNumber}
              </h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {confirmation.mode === "PENDING_REVIEW"
                ? "Your table already has an active bill. Our staff has received your add-on order request and will review and add it shortly."
                : "Your order has been sent to our counter for confirmation. Payment will be settled with our staff when you finish."}
            </p>
            <div className="flex items-center justify-between pt-1 text-xs font-bold text-[var(--text-primary)]">
              <span>
                {confirmation.tableNumber
                  ? `Table ${confirmation.tableNumber}`
                  : "Counter / Take Away"}
              </span>
              <span>
                Est. Total:{" "}
                {formatMoney(
                  confirmation.subtotalMinor,
                  menu.organization.currency
                )}
              </span>
            </div>
          </div>
        )}

        {menu.menuSettings.welcomeMessage && (
          <p className="text-xs text-[var(--text-secondary)]">
            {menu.menuSettings.welcomeMessage}
          </p>
        )}

        {/* Search & Categories */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search menu items..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm"
            />
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCategoryId("ALL")}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                categoryId === "ALL"
                  ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                  : "border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              }`}
            >
              All Menu
            </button>
            {menu.categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryId(cat.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  categoryId === cat.id
                    ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                    : "border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Product List */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filteredProducts.map((p) => {
            const displayPrice =
              p.hasVariations && p.variations.length > 0
                ? `From ${formatMoney(
                    Math.min(...p.variations.map((v) => v.salePriceMinor)),
                    menu.organization.currency
                  )}`
                : formatMoney(p.salePriceMinor, menu.organization.currency);

            return (
              <div
                key={p.id}
                className={`rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 flex gap-3.5 ${
                  !p.available ? "opacity-60" : ""
                }`}
              >
                <div className="h-20 w-20 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] overflow-hidden shrink-0 flex items-center justify-center">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Package className="h-6 w-6 text-[var(--text-muted)]/50" />
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                        {p.name}
                      </h3>
                      {!p.available && (
                        <Badge variant="danger">Sold Out</Badge>
                      )}
                    </div>
                    {p.description && (
                      <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-0.5">
                        {p.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-2">
                    <span className="text-xs font-extrabold text-[var(--brand-text)]">
                      {displayPrice}
                    </span>
                    <Button
                      size="sm"
                      disabled={!p.available}
                      onClick={() => handleProductTap(p)}
                    >
                      {p.hasVariations ? "Choose" : "Add"}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {/* Mobile Floating Cart Bar */}
      {totalItems > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-40 mx-auto max-w-3xl">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="w-full flex items-center justify-between rounded-2xl bg-[var(--brand-primary)] text-[var(--brand-primary-fg)] px-5 py-3.5 shadow-xl cursor-pointer hover:bg-[var(--brand-primary-hover)] transition-colors"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="h-5 w-5" />
              <span className="text-sm font-bold">
                Review Order ({totalItems} {totalItems === 1 ? "item" : "items"})
              </span>
            </div>
            <span className="text-sm font-extrabold">
              {formatMoney(subtotalMinor, menu.organization.currency)}
            </span>
          </button>
        </div>
      )}

      {/* Variation Modal */}
      <Modal
        open={Boolean(varProduct)}
        onClose={() => setVarProduct(null)}
        size="sm"
        title={varProduct?.name || "Select Option"}
      >
        {varProduct && (
          <div className="space-y-4">
            <div className="space-y-2">
              {varProduct.variations.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  disabled={!v.available}
                  onClick={() => setChosenVarId(v.id)}
                  className={`w-full flex items-center justify-between rounded-xl border p-3 text-left ${
                    !v.available
                      ? "opacity-50 cursor-not-allowed border-[var(--border-subtle)]"
                      : chosenVarId === v.id
                      ? "border-[var(--brand-primary)] bg-[var(--brand-soft)] cursor-pointer"
                      : "border-[var(--border-default)] cursor-pointer"
                  }`}
                >
                  <div>
                    <p className="text-sm font-bold">{v.name}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {v.available ? "Available" : "Sold Out"}
                    </p>
                  </div>
                  <span className="text-sm font-extrabold text-[var(--brand-text)]">
                    {formatMoney(v.salePriceMinor, menu.organization.currency)}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
              <input
                type="number"
                min={1}
                value={varQty}
                onChange={(e) => setVarQty(e.target.value)}
                className="w-20 h-9 rounded-xl border border-[var(--border-default)] text-center text-sm font-bold"
              />
              <Button onClick={confirmVariation}>Add to Order</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Review & Place Order Modal */}
      <Modal
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title="Review Your Order"
        description={
          menu.table
            ? `Sending directly to staff for ${menu.table.name} (#${menu.table.tableNumber})`
            : "Your order will be queued for staff confirmation."
        }
      >
        <div className="space-y-4">
          <div className="space-y-2.5 max-h-60 overflow-y-auto">
            {cart.map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[var(--text-primary)]">
                    {item.productName}
                    {item.variationName ? ` (${item.variationName})` : ""}
                  </p>
                  <p className="text-[var(--text-muted)]">
                    {formatMoney(item.unitPriceMinor, menu.organization.currency)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateQty(item.key, item.quantity - 1)}
                    className="h-7 w-7 rounded-lg border border-[var(--border-default)] flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="font-bold w-5 text-center">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQty(item.key, item.quantity + 1)}
                    className="h-7 w-7 rounded-lg border border-[var(--border-default)] flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateQty(item.key, 0)}
                    className="p-1 text-red-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {menu.menuSettings.allowCustomerNotes && (
            <Textarea
              label="Special Instructions (Optional)"
              placeholder="e.g. Less spicy, no onions, extra napkins..."
              value={customerNotes}
              onChange={(e) => setCustomerNotes(e.target.value)}
            />
          )}

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-sm font-extrabold">
            <span>Estimated Total</span>
            <span>{formatMoney(subtotalMinor, menu.organization.currency)}</span>
          </div>

          <Button
            className="w-full"
            size="lg"
            loading={submitting}
            onClick={placeOrder}
          >
            Place Order (Pay with Staff)
          </Button>
        </div>
      </Modal>
    </div>
  );
}

export default function PublicDigitalMenuPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-[var(--text-muted)]">
          Loading menu...
        </div>
      }
    >
      <PublicMenuContent />
    </Suspense>
  );
}
