"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Banknote,
  Clock,
  CreditCard,
  FileEdit,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState, PageSkeleton } from "@/components/ui/states";
import {
  ReceiptModal,
  type ReceiptOrderData,
} from "@/components/operations/receipt-modal";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { calculateDiscountMinor, formatMoney, toMinor } from "@/lib/money";
import {
  ORDER_TYPE_LABELS,
  type DiscountType,
  type OrderType,
  type PaymentMethod,
} from "@/types";

interface PosVariation {
  id: string;
  name: string;
  sku: string;
  unitSymbol: string;
  salePriceMinor: number;
  stock: number;
  status: "ACTIVE" | "INACTIVE";
}

interface PosProduct {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  unitSymbol: string;
  imageUrl: string | null;
  hasVariations: boolean;
  salePriceMinor: number;
  stock: number;
  variations: PosVariation[];
  status: "ACTIVE" | "INACTIVE";
}

interface CartItem {
  key: string;
  productId: string;
  productName: string;
  variationId: string | null;
  variationName: string | null;
  sku: string;
  unitSymbol: string;
  unitPriceMinor: number;
  quantity: number;
  maxStock: number;
}

interface ActiveDiscount {
  id: string;
  name: string;
  type: DiscountType;
  value: number;
  minOrderAmountMinor: number;
}

interface PosTableOption {
  id: string;
  tableNumber: string;
  name: string;
  occupancyStatus: "AVAILABLE" | "OCCUPIED";
  activeDraftId: string | null;
}

interface PosCustomerOption {
  id: string;
  customerCode: string;
  fullName: string;
  phone: string;
  creditLimitMinor: number;
  outstandingCreditMinor: number;
}

function makeIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function PosTerminalContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { organization, branches, selectedBranchId, effectiveModules } =
    useWorkspace();

  const activeBranchId =
    selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id || "";
  const tablesEnabled = effectiveModules.includes("tables");
  const customersEnabled =
    effectiveModules.includes("customers") ||
    effectiveModules.includes("customer_credit") ||
    effectiveModules.includes("installments");
  const creditEnabled = effectiveModules.includes("customer_credit");
  const emiEnabled = effectiveModules.includes("installments");

  // Catalog & POS Metadata
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [discounts, setDiscounts] = useState<ActiveDiscount[]>([]);
  const [tables, setTables] = useState<PosTableOption[]>([]);
  const [customers, setCustomers] = useState<PosCustomerOption[]>([]);
  const [activeShift, setActiveShift] = useState<{
    id: string;
    shiftNumber: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  // Filters & Bulk Qty Entry
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("ALL");
  const [quickQty, setQuickQty] = useState("1");

  // Cart & Checkout State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderType, setOrderType] = useState<OrderType>(
    organization.allowedOrderTypes[0] || "GENERAL_SALE"
  );
  const [selectedTableId, setSelectedTableId] = useState<string>("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");
  const [creditDueDate, setCreditDueDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [emiModalOpen, setEmiModalOpen] = useState(false);
  const [emiDownPayment, setEmiDownPayment] = useState("0");
  const [emiCount, setEmiCount] = useState("6");
  const [emiFrequency, setEmiFrequency] = useState<"MONTHLY" | "BIWEEKLY" | "WEEKLY">("MONTHLY");
  const [emiFirstDueDate, setEmiFirstDueDate] = useState<string>(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [emiNotes, setEmiNotes] = useState("");
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [activeDraftNumber, setActiveDraftNumber] = useState<string | null>(null);
  const [selectedDiscountId, setSelectedDiscountId] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [cashReceived, setCashReceived] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    makeIdempotencyKey()
  );

  // Modals & Processing
  const [variationModalProduct, setVariationModalProduct] =
    useState<PosProduct | null>(null);
  const [chosenVariationId, setChosenVariationId] = useState<string>("");
  const [variationQty, setVariationQty] = useState<string>("1");
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [paying, setPaying] = useState(false);
  const [completedReceipt, setCompletedReceipt] =
    useState<ReceiptOrderData | null>(null);

  const loadPosData = useCallback(async () => {
    setLoading(true);
    try {
      const bqs = activeBranchId
        ? `branchId=${encodeURIComponent(activeBranchId)}`
        : "";
      const [prodRes, catRes, discRes, shiftRes, tableRes, custRes] = await Promise.all([
        fetch(`/api/workspace/inventory/products?status=ACTIVE&limit=100&${bqs}`),
        fetch("/api/workspace/inventory/categories"),
        fetch("/api/workspace/discounts?activeOnly=true"),
        fetch(`/api/workspace/shifts?${bqs}`),
        tablesEnabled
          ? fetch(`/api/workspace/tables?${bqs}`)
          : Promise.resolve(null),
        customersEnabled
          ? fetch("/api/workspace/customers?status=ACTIVE&limit=100")
          : Promise.resolve(null),
      ]);

      if (prodRes.ok) {
        const p = await prodRes.json();
        setProducts(p.products || []);
      }
      if (catRes.ok) {
        const c = await catRes.json();
        setCategories(
          (c.categories || []).filter((x: { status: string }) => x.status === "ACTIVE")
        );
      }
      if (discRes.ok) {
        const d = await discRes.json();
        setDiscounts(d.discounts || []);
      }
      if (shiftRes.ok) {
        const s = await shiftRes.json();
        setActiveShift(s.activeShift || null);
      }
      if (tableRes && tableRes.ok) {
        const t = await tableRes.json();
        setTables(
          (t.tables || []).filter((x: { status: string }) => x.status === "ACTIVE")
        );
      }
      if (custRes && custRes.ok) {
        const cu = await custRes.json();
        setCustomers(cu.customers || []);
      }
    } catch {
      toast.error("Failed to load POS catalog.");
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, tablesEnabled, customersEnabled]);

  useEffect(() => {
    loadPosData();
  }, [loadPosData]);

  // Load draft or pre-selected table from query parameters
  useEffect(() => {
    const qDraftId = searchParams.get("draftId");
    const qTableId = searchParams.get("tableId");

    if (qTableId && tablesEnabled) {
      setOrderType("DINE_IN");
      setSelectedTableId(qTableId);
    }

    if (qDraftId) {
      (async () => {
        const res = await fetch(`/api/workspace/drafts/${qDraftId}`);
        if (!res.ok) return;
        const json = await res.json();
        const d = json.draft;
        if (!d || d.status !== "ACTIVE") return;

        setActiveDraftId(d.id);
        setActiveDraftNumber(d.draftNumber);
        setOrderType(d.orderType);
        setSelectedTableId(d.tableId || "");
        setSelectedDiscountId(d.discountId || "");
        setNotes(d.notes || "");
        setCart(
          d.items.map(
            (i: {
              productId: string;
              productName: string;
              variationId: string | null;
              variationName: string | null;
              sku: string;
              unitSymbol: string;
              unitPriceMinor: number;
              quantity: number;
            }) => ({
              key: `${i.productId}::${i.variationId || "SIMPLE"}`,
              productId: i.productId,
              productName: i.productName,
              variationId: i.variationId,
              variationName: i.variationName,
              sku: i.sku,
              unitSymbol: i.unitSymbol,
              unitPriceMinor: i.unitPriceMinor,
              quantity: i.quantity,
              maxStock: 99999,
            })
          )
        );
        setIdempotencyKey(makeIdempotencyKey());
        toast.info(`Loaded draft ${d.draftNumber} into POS.`);
      })();
    }
  }, [searchParams, tablesEnabled]);

  // Helper to get latest stock for any product/variation
  const getLiveStock = useCallback(
    (productId: string, variationId: string | null) => {
      const p = products.find((item) => item.id === productId);
      if (!p) return 0;
      if (p.hasVariations && variationId) {
        return p.variations.find((v) => v.id === variationId)?.stock ?? 0;
      }
      return p.stock;
    },
    [products]
  );

  function addItemToCart(item: Omit<CartItem, "key">) {
    const key = `${item.productId}::${item.variationId || "SIMPLE"}`;
    const available = getLiveStock(item.productId, item.variationId);
    if (available <= 0) {
      toast.error(`${item.productName} is currently out of stock.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      const nextQty = (existing?.quantity ?? 0) + item.quantity;
      if (nextQty > available) {
        toast.error(
          `Only ${available} ${item.unitSymbol} available for ${item.productName}${
            item.variationName ? ` (${item.variationName})` : ""
          }.`
        );
        return prev;
      }
      if (existing) {
        return prev.map((c) =>
          c.key === key ? { ...c, quantity: nextQty, maxStock: available } : c
        );
      }
      return [...prev, { ...item, key, maxStock: available }];
    });
  }

  function handleProductClick(p: PosProduct) {
    const qtyToAdd = Math.max(1, parseInt(quickQty, 10) || 1);
    if (p.hasVariations) {
      const firstAvail =
        p.variations.find((v) => v.status === "ACTIVE" && v.stock > 0) ||
        p.variations[0];
      setVariationModalProduct(p);
      setChosenVariationId(firstAvail?.id || "");
      setVariationQty(String(qtyToAdd));
      return;
    }

    addItemToCart({
      productId: p.id,
      productName: p.name,
      variationId: null,
      variationName: null,
      sku: p.sku,
      unitSymbol: p.unitSymbol,
      unitPriceMinor: p.salePriceMinor,
      quantity: qtyToAdd,
      maxStock: p.stock,
    });
  }

  function confirmVariationAdd() {
    if (!variationModalProduct) return;
    const v = variationModalProduct.variations.find(
      (item) => item.id === chosenVariationId
    );
    if (!v) {
      toast.error("Select a variation.");
      return;
    }
    const qty = Math.max(1, parseInt(variationQty, 10) || 1);
    addItemToCart({
      productId: variationModalProduct.id,
      productName: variationModalProduct.name,
      variationId: v.id,
      variationName: v.name,
      sku: v.sku,
      unitSymbol: v.unitSymbol,
      unitPriceMinor: v.salePriceMinor,
      quantity: qty,
      maxStock: v.stock,
    });
    setVariationModalProduct(null);
  }

  function updateCartQuantity(key: string, nextQty: number) {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.key !== key));
      return;
    }
    setCart((prev) =>
      prev.map((c) => {
        if (c.key !== key) return c;
        const available = getLiveStock(c.productId, c.variationId);
        if (available > 0 && nextQty > available) {
          toast.error(`Maximum available stock is ${available}.`);
          return { ...c, quantity: available };
        }
        return { ...c, quantity: nextQty };
      })
    );
  }

  function resetPosOrder() {
    setCart([]);
    setActiveDraftId(null);
    setActiveDraftNumber(null);
    setSelectedTableId("");
    setSelectedCustomerId("");
    setSelectedDiscountId("");
    setPaymentMethod("CASH");
    setCashReceived("");
    setNotes("");
    setEmiDownPayment("0");
    setEmiNotes("");
    setIdempotencyKey(makeIdempotencyKey());
    router.replace("/workspace/pos");
  }

  // Cart Calculations (Integer minor units — revalidated authoritatively on server)
  const subtotalMinor = useMemo(
    () => cart.reduce((sum, item) => sum + item.unitPriceMinor * item.quantity, 0),
    [cart]
  );

  const selectedDiscount = useMemo(
    () => discounts.find((d) => d.id === selectedDiscountId) ?? null,
    [discounts, selectedDiscountId]
  );

  const discountEligible =
    selectedDiscount && subtotalMinor >= selectedDiscount.minOrderAmountMinor;

  const discountAmountMinor = useMemo(() => {
    if (!selectedDiscount || !discountEligible) return 0;
    return calculateDiscountMinor(
      subtotalMinor,
      selectedDiscount.type,
      selectedDiscount.value
    );
  }, [selectedDiscount, discountEligible, subtotalMinor]);

  const finalTotalMinor = Math.max(0, subtotalMinor - discountAmountMinor);

  const cashReceivedMinor =
    cashReceived.trim() !== "" ? toMinor(Number(cashReceived) || 0) : finalTotalMinor;
  const changeAmountMinor = Math.max(0, cashReceivedMinor - finalTotalMinor);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  // Live EMI Schedule Preview (exact integer minor-unit rounding matching backend)
  const emiPreviewSchedule = useMemo(() => {
    const downMinor = Math.max(0, toMinor(Number(emiDownPayment) || 0));
    const remainingMinor = Math.max(0, finalTotalMinor - downMinor);
    const count = Math.max(1, Math.min(60, parseInt(emiCount, 10) || 1));
    if (remainingMinor <= 0) return { downMinor, remainingMinor: 0, items: [] };
    const base = Math.floor(remainingMinor / count);
    const rem = remainingMinor - base * count;
    const start = emiFirstDueDate ? new Date(emiFirstDueDate) : new Date();
    const items = Array.from({ length: count }, (_, idx) => {
      const due = new Date(start);
      if (emiFrequency === "MONTHLY") due.setMonth(due.getMonth() + idx);
      else if (emiFrequency === "BIWEEKLY") due.setDate(due.getDate() + idx * 14);
      else due.setDate(due.getDate() + idx * 7);
      return {
        installmentNumber: idx + 1,
        dueDate: due.toISOString().slice(0, 10),
        amountMinor: idx === count - 1 ? base + rem : base,
      };
    });
    return { downMinor, remainingMinor, items };
  }, [finalTotalMinor, emiDownPayment, emiCount, emiFrequency, emiFirstDueDate]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryId !== "ALL" && p.categoryId !== categoryId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.variations.some(
          (v) =>
            v.name.toLowerCase().includes(q) || v.sku.toLowerCase().includes(q)
        )
      );
    });
  }, [products, categoryId, search]);

  async function handleSaveDraft() {
    if (cart.length === 0) {
      toast.error("Add items to the cart before saving a draft.");
      return;
    }
    setSavingDraft(true);
    try {
      const payload = {
        branchId: activeBranchId || undefined,
        orderType,
        tableId: orderType === "DINE_IN" ? selectedTableId || null : null,
        discountId: discountEligible ? selectedDiscountId : null,
        notes: notes.trim(),
        items: cart.map((c) => ({
          productId: c.productId,
          variationId: c.variationId,
          quantity: c.quantity,
        })),
      };

      const url = activeDraftId
        ? `/api/workspace/drafts/${activeDraftId}`
        : "/api/workspace/drafts";
      const method = activeDraftId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save draft");

      toast.success(
        activeDraftId
          ? `Draft ${json.draftNumber} updated.`
          : `Draft ${json.draftNumber} saved.`
      );
      setActiveDraftId(json.id);
      setActiveDraftNumber(json.draftNumber);
      loadPosData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save draft");
    } finally {
      setSavingDraft(false);
    }
  }

  async function executeFinalizeOrder(includeEmiPlan = false) {
    setPaying(true);
    try {
      const res = await fetch("/api/workspace/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: activeBranchId || undefined,
          idempotencyKey,
          orderType,
          tableId: orderType === "DINE_IN" ? selectedTableId || null : null,
          customerId: selectedCustomerId || null,
          draftId: activeDraftId,
          discountId: discountEligible ? selectedDiscountId : null,
          paymentMethod,
          cashReceived:
            paymentMethod === "CASH"
              ? cashReceived.trim() !== ""
                ? Number(cashReceived)
                : finalTotalMinor / 100
              : null,
          creditDueDate:
            paymentMethod === "CREDIT" && creditDueDate ? creditDueDate : null,
          emiPlan:
            includeEmiPlan && paymentMethod === "EMI"
              ? {
                  downPayment: Number(emiDownPayment) || 0,
                  numberOfInstallments: Math.max(1, parseInt(emiCount, 10) || 1),
                  frequency: emiFrequency,
                  firstDueDate: emiFirstDueDate,
                  notes: emiNotes.trim(),
                }
              : null,
          notes: notes.trim(),
          items: cart.map((c) => ({
            productId: c.productId,
            variationId: c.variationId,
            quantity: c.quantity,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Checkout failed");

      toast.success(
        json.installmentPlanNumber
          ? `Order ${json.order.orderNumber} & EMI Plan ${json.installmentPlanNumber} created!`
          : `Order ${json.order.orderNumber} finalized!`
      );
      setEmiModalOpen(false);
      setCompletedReceipt(json.order);
      resetPosOrder();
      loadPosData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Order finalization failed");
    } finally {
      setPaying(false);
    }
  }

  async function handlePayNow() {
    if (cart.length === 0) {
      toast.error("Cart is empty.");
      return;
    }
    if (!activeShift) {
      toast.error("Open a branch shift before finalizing payment.");
      return;
    }
    if (paymentMethod === "CASH" && cashReceivedMinor < finalTotalMinor) {
      toast.error("Cash received is less than the payable total.");
      return;
    }
    if (paymentMethod === "CREDIT") {
      if (!selectedCustomerId) {
        toast.error("Select a customer before finalizing a Credit sale.");
        return;
      }
      if (
        selectedCustomer &&
        selectedCustomer.creditLimitMinor > 0 &&
        selectedCustomer.outstandingCreditMinor + finalTotalMinor >
          selectedCustomer.creditLimitMinor
      ) {
        toast.error(
          `Sale exceeds ${selectedCustomer.fullName}'s credit limit of ${formatMoney(
            selectedCustomer.creditLimitMinor,
            organization.currency
          )}.`
        );
        return;
      }
    }
    if (paymentMethod === "EMI") {
      if (!selectedCustomerId) {
        toast.error("Select a customer before creating an EMI installment sale.");
        return;
      }
      setEmiModalOpen(true);
      return;
    }

    await executeFinalizeOrder(false);
  }

  if (loading) return <PageSkeleton />;

  return (
    <div className="space-y-4">
      {/* Shift Status Bar */}
      {!activeShift ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>No active shift for this branch.</strong> You can browse products and save drafts, but <strong>Pay Now is disabled</strong> until a shift is opened.
            </span>
          </div>
          <Link href="/workspace/shifts">
            <Button size="sm">
              <Clock className="h-3.5 w-3.5" />
              Open Shift
            </Button>
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--brand-border)] bg-[var(--brand-soft)]/50 px-4 py-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-semibold text-[var(--text-primary)]">
              Active Shift: <span className="font-mono">{activeShift.shiftNumber}</span>
            </span>
            {activeDraftNumber && (
              <Badge variant="warning">Editing Draft {activeDraftNumber}</Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/workspace/drafts"
              className="font-semibold text-[var(--brand-text)] hover:underline"
            >
              Order Drafts
            </Link>
            {tablesEnabled && (
              <>
                <span className="text-[var(--text-muted)]">•</span>
                <Link
                  href="/workspace/tables"
                  className="font-semibold text-[var(--brand-text)] hover:underline"
                >
                  Floor Tables
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Split POS Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT SIDE: Search, Categories, Bulk Qty, Product Grid */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search products by name or scan/type SKU..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] pl-10 pr-3.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
                />
              </div>

              {/* Bulk Quick-Add Qty (great for wholesale/general stores) */}
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 h-10 shrink-0">
                <span className="text-[11px] font-semibold text-[var(--text-muted)] whitespace-nowrap">
                  Add Qty:
                </span>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  aria-label="Bulk add quantity"
                  value={quickQty}
                  onChange={(e) => setQuickQty(e.target.value)}
                  className="w-14 bg-transparent text-sm font-bold text-[var(--text-primary)] focus:outline-none text-center"
                />
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryId("ALL")}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  categoryId === "ALL"
                    ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                    : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                All ({products.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    categoryId === cat.id
                      ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                      : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <EmptyState
              icon={<Package className="h-5 w-5" />}
              title="No matching active products"
              description="Adjust your search filter or add products in Inventory."
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredProducts.map((p) => {
                const outOfStock = p.stock <= 0;
                const priceDisplay =
                  p.hasVariations && p.variations.length > 0
                    ? `From ${formatMoney(
                        Math.min(...p.variations.map((v) => v.salePriceMinor)),
                        organization.currency
                      )}`
                    : formatMoney(p.salePriceMinor, organization.currency);

                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => handleProductClick(p)}
                    className={`group text-left rounded-2xl border p-3 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] flex flex-col justify-between bg-[var(--bg-surface)] ${
                      outOfStock
                        ? "opacity-55 border-[var(--border-subtle)] cursor-not-allowed"
                        : "border-[var(--border-default)] hover:-translate-y-1.5 hover:border-[var(--brand-primary)] hover:shadow-[var(--shadow-hover)] cursor-pointer active:translate-y-0 active:scale-[0.98]"
                    }`}
                  >
                    <div>
                      <div className="relative h-24 w-full rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] overflow-hidden flex items-center justify-center mb-2.5">
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            className="h-full w-full object-cover transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110"
                          />
                        ) : (
                          <Package className="h-7 w-7 text-[var(--text-muted)]/60 transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:scale-115 group-hover:-rotate-6" />
                        )}
                        {p.hasVariations && (
                          <span className="absolute top-1.5 right-1.5 rounded-md bg-[var(--brand-primary)] text-[var(--brand-primary-fg)] px-1.5 py-0.5 text-[10px] font-bold">
                            {p.variations.length} opts
                          </span>
                        )}
                        {outOfStock && (
                          <span className="absolute inset-0 bg-black/45 flex items-center justify-center text-[11px] font-bold text-white">
                            Out of Stock
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-[var(--text-primary)] line-clamp-2 leading-snug">
                        {p.name}
                      </p>
                      <p className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5 truncate">
                        {p.sku}
                      </p>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-[var(--brand-text)]">
                        {priceDisplay}
                      </span>
                      <span
                        className={`text-[10px] font-semibold ${
                          outOfStock
                            ? "text-red-500"
                            : p.stock <= 5
                            ? "text-amber-600"
                            : "text-[var(--text-muted)]"
                        }`}
                      >
                        {p.stock} {p.unitSymbol}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT SIDE: Sticky Checkout Panel */}
        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 min-w-0">
          <div className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] flex flex-col lg:max-h-[calc(100vh-5.75rem)] overflow-hidden">
            {/* Cart Header */}
            <div className="shrink-0 px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShoppingCart className="h-4 w-4 text-[var(--brand-text)] shrink-0" />
                <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                  Current Order ({cart.reduce((s, i) => s + i.quantity, 0)})
                </span>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setClearConfirmOpen(true)}
                  className="text-xs font-semibold text-red-500 hover:underline cursor-pointer shrink-0"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Scrollable Order Options & Cart Body */}
            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
              {/* Order Type & Table */}
              <div className="px-4 py-3 border-b border-[var(--border-subtle)] space-y-2.5 bg-[var(--bg-canvas)]/50">
              <div className="flex flex-wrap gap-1.5">
                {organization.allowedOrderTypes.map((ot) => (
                  <button
                    key={ot}
                    type="button"
                    onClick={() => setOrderType(ot)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                      orderType === ot
                        ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                        : "border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {ORDER_TYPE_LABELS[ot]}
                  </button>
                ))}
              </div>

              {orderType === "DINE_IN" && tablesEnabled && (
                <select
                  aria-label="Select dining table"
                  value={selectedTableId}
                  onChange={(e) => setSelectedTableId(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                >
                  <option value="">Select Table (Optional)</option>
                  {tables.map((t) => {
                    const busyByOther =
                      t.occupancyStatus === "OCCUPIED" &&
                      t.activeDraftId !== activeDraftId;
                    return (
                      <option key={t.id} value={t.id} disabled={busyByOther}>
                        {t.name} (#{t.tableNumber}) —{" "}
                        {busyByOther ? "Occupied" : "Available"}
                      </option>
                    );
                  })}
                </select>
              )}

              {customersEnabled && (
                <div className="space-y-1">
                  <select
                    aria-label="Select customer"
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <option value="">
                      {paymentMethod === "CREDIT" || paymentMethod === "EMI"
                        ? "Select Customer (Required)..."
                        : "Walk-in Customer (Optional)"}
                    </option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.customerCode}) — {c.phone}
                      </option>
                    ))}
                  </select>
                  {selectedCustomer && (
                    <div className="flex items-center justify-between text-[10px] px-1 text-[var(--text-muted)]">
                      <span>
                        Balance:{" "}
                        <strong className="text-[var(--text-primary)]">
                          {formatMoney(
                            selectedCustomer.outstandingCreditMinor,
                            organization.currency
                          )}
                        </strong>
                      </span>
                      <span>
                        Limit:{" "}
                        <strong>
                          {selectedCustomer.creditLimitMinor > 0
                            ? formatMoney(
                                selectedCustomer.creditLimitMinor,
                                organization.currency
                              )
                            : "Not set"}
                        </strong>
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Cart Items List */}
            <div className="flex-1 px-4 py-3 space-y-2.5">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center text-center py-5 text-xs text-[var(--text-muted)]">
                  <ShoppingCart className="h-6 w-6 mb-1.5 opacity-35" />
                  <p className="font-semibold text-[var(--text-secondary)]">
                    Cart is empty
                  </p>
                  <p className="mt-0.5">
                    Click products on the left to add them to this order.
                  </p>
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.key}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[var(--text-primary)] leading-snug">
                          {item.productName}
                          {item.variationName ? ` (${item.variationName})` : ""}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {formatMoney(item.unitPriceMinor, organization.currency)} /{" "}
                          {item.unitSymbol}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.key, 0)}
                        aria-label={`Remove ${item.productName}`}
                        className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer p-0.5"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)]">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(item.key, item.quantity - 1)
                          }
                          className="h-7 w-7 flex items-center justify-center hover:bg-[var(--bg-subtle)] rounded-l-lg cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          value={item.quantity}
                          aria-label={`Quantity for ${item.productName}`}
                          onChange={(e) =>
                            updateCartQuantity(
                              item.key,
                              parseInt(e.target.value, 10) || 1
                            )
                          }
                          className="w-12 h-7 text-center text-xs font-bold bg-transparent focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(item.key, item.quantity + 1)
                          }
                          className="h-7 w-7 flex items-center justify-center hover:bg-[var(--bg-subtle)] rounded-r-lg cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <span className="text-xs font-bold text-[var(--text-primary)]">
                        {formatMoney(
                          item.unitPriceMinor * item.quantity,
                          organization.currency
                        )}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
            </div>

            {/* Pinned Discount, Totals, Payment, Actions */}
            <div className="shrink-0 border-t border-[var(--border-subtle)] p-3.5 space-y-2.5 bg-[var(--bg-surface)]">
              {/* Eligible Discounts */}
              {discounts.length > 0 && (
                <div>
                  <select
                    aria-label="Apply active discount"
                    value={selectedDiscountId}
                    onChange={(e) => setSelectedDiscountId(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <option value="">No discount applied</option>
                    {discounts.map((d) => {
                      const eligible = subtotalMinor >= d.minOrderAmountMinor;
                      return (
                        <option key={d.id} value={d.id} disabled={!eligible}>
                          {d.name} (
                          {d.type === "PERCENTAGE"
                            ? `${d.value}%`
                            : `${organization.currency} ${d.value}`}
                          )
                          {!eligible
                            ? ` — Min ${formatMoney(
                                d.minOrderAmountMinor,
                                organization.currency
                              )}`
                            : ""}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {/* Totals */}
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Subtotal</span>
                  <span>{formatMoney(subtotalMinor, organization.currency)}</span>
                </div>
                {discountAmountMinor > 0 && selectedDiscount && (
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span>Discount ({selectedDiscount.name})</span>
                    <span>
                      -{formatMoney(discountAmountMinor, organization.currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-base font-extrabold text-[var(--text-primary)] pt-1 border-t border-[var(--border-subtle)]">
                  <span>Payable Total</span>
                  <span>
                    {formatMoney(finalTotalMinor, organization.currency)}
                  </span>
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: "CASH", label: "Cash", available: true },
                      { id: "CARD", label: "Card", available: true },
                      { id: "CREDIT", label: "Credit", available: creditEnabled },
                      { id: "EMI", label: "EMI", available: emiEnabled },
                    ] as const
                  ).map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      disabled={!pm.available}
                      title={
                        pm.available
                          ? pm.label
                          : `${pm.label} module is not enabled for your account`
                      }
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`h-8 rounded-lg text-[11px] font-semibold transition-colors ${
                        !pm.available
                          ? "border border-dashed border-[var(--border-default)] text-[var(--text-muted)] opacity-50 cursor-not-allowed"
                          : paymentMethod === pm.id
                          ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)] cursor-pointer"
                          : "border border-[var(--border-default)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] cursor-pointer"
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>

                {paymentMethod === "CASH" && cart.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2 text-xs">
                    <span className="text-[var(--text-muted)] shrink-0">
                      Cash Received:
                    </span>
                    <input
                      type="number"
                      min={0}
                      placeholder={String(finalTotalMinor / 100)}
                      value={cashReceived}
                      onChange={(e) => setCashReceived(e.target.value)}
                      className="w-24 bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-lg px-2 py-1 text-xs font-bold"
                    />
                    <span className="ml-auto text-[11px] font-semibold text-emerald-600 whitespace-nowrap">
                      Change:{" "}
                      {formatMoney(changeAmountMinor, organization.currency)}
                    </span>
                  </div>
                )}

                {paymentMethod === "CREDIT" && (
                  <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[var(--text-muted)] shrink-0">Credit Due Date:</span>
                      <input
                        type="date"
                        value={creditDueDate}
                        onChange={(e) => setCreditDueDate(e.target.value)}
                        className="bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-lg px-2 py-1 text-xs font-semibold min-w-0 max-w-full"
                      />
                    </div>
                    {!selectedCustomer && (
                      <p className="text-[11px] text-amber-600 font-medium">
                        Select a customer above to record receivable on credit.
                      </p>
                    )}
                  </div>
                )}

                {paymentMethod === "EMI" && (
                  <div className="rounded-xl bg-[var(--brand-soft)]/50 border border-[var(--brand-border)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
                    Click <strong>Configure EMI</strong> below to set down payment, schedule & finalize atomically.
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Button
                  variant="outline"
                  loading={savingDraft}
                  disabled={cart.length === 0 || paying}
                  onClick={handleSaveDraft}
                >
                  <FileEdit className="h-4 w-4" />
                  {activeDraftId ? "Update Draft" : "Save Draft"}
                </Button>
                <Button
                  loading={paying}
                  disabled={cart.length === 0 || !activeShift}
                  onClick={handlePayNow}
                >
                  {paymentMethod === "CARD" ? (
                    <CreditCard className="h-4 w-4" />
                  ) : (
                    <Banknote className="h-4 w-4" />
                  )}
                  {paymentMethod === "EMI" ? "Configure EMI" : "Pay Now"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Variation Selection Modal */}
      <Modal
        open={Boolean(variationModalProduct)}
        onClose={() => setVariationModalProduct(null)}
        size="sm"
        title={variationModalProduct?.name || "Select Variation"}
        description="Choose variation and quantity to add to cart."
      >
        {variationModalProduct && (
          <div className="space-y-4">
            <div className="space-y-2">
              {variationModalProduct.variations
                .filter((v) => v.status === "ACTIVE")
                .map((v) => {
                  const unavailable = v.stock <= 0;
                  const selected = chosenVariationId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={unavailable}
                      onClick={() => setChosenVariationId(v.id)}
                      className={`w-full flex items-center justify-between rounded-xl border p-3 text-left transition-colors ${
                        unavailable
                          ? "opacity-50 border-[var(--border-subtle)] cursor-not-allowed"
                          : selected
                          ? "border-[var(--brand-primary)] bg-[var(--brand-soft)] cursor-pointer"
                          : "border-[var(--border-default)] bg-[var(--bg-surface)] cursor-pointer"
                      }`}
                    >
                      <div>
                        <p className="text-sm font-bold text-[var(--text-primary)]">
                          {v.name}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {v.sku} •{" "}
                          {unavailable
                            ? "Out of stock"
                            : `${v.stock} ${v.unitSymbol} available`}
                        </p>
                      </div>
                      <span className="text-sm font-extrabold text-[var(--brand-text)]">
                        {formatMoney(v.salePriceMinor, organization.currency)}
                      </span>
                    </button>
                  );
                })}
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Qty:
                </label>
                <input
                  type="number"
                  min={1}
                  value={variationQty}
                  onChange={(e) => setVariationQty(e.target.value)}
                  className="w-20 h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm font-bold text-center"
                />
              </div>
              <Button onClick={confirmVariationAdd}>Add to Cart</Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={() => {
          resetPosOrder();
          setClearConfirmOpen(false);
        }}
        title="Clear current cart?"
        description="This removes all unsaved items from the active checkout cart."
        confirmLabel="Clear Cart"
      />

      <Modal
        open={emiModalOpen}
        onClose={() => setEmiModalOpen(false)}
        size="lg"
        title="Configure Installment (EMI) Plan"
        description={`Straightforward zero-interest installment plan for ${selectedCustomer?.fullName || "customer"}.`}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 text-xs">
            <div>
              <p className="text-[var(--text-muted)]">Total Sale</p>
              <p className="font-extrabold text-[var(--text-primary)] mt-0.5">
                {formatMoney(finalTotalMinor, organization.currency)}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">Down Payment</p>
              <p className="font-extrabold text-emerald-600 mt-0.5">
                {formatMoney(emiPreviewSchedule.downMinor, organization.currency)}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">Remaining Financed</p>
              <p className="font-extrabold text-[var(--brand-text)] mt-0.5">
                {formatMoney(emiPreviewSchedule.remainingMinor, organization.currency)}
              </p>
            </div>
            <div>
              <p className="text-[var(--text-muted)]">Customer</p>
              <p className="font-bold text-[var(--text-primary)] mt-0.5 truncate">
                {selectedCustomer?.fullName}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Down Payment ({organization.currency})
              </label>
              <input
                type="number"
                min={0}
                max={Math.max(0, finalTotalMinor / 100 - 1)}
                value={emiDownPayment}
                onChange={(e) => setEmiDownPayment(e.target.value)}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Number of Installments
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={emiCount}
                onChange={(e) => setEmiCount(e.target.value)}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                Payment Frequency
              </label>
              <select
                value={emiFrequency}
                onChange={(e) =>
                  setEmiFrequency(
                    e.target.value as "MONTHLY" | "BIWEEKLY" | "WEEKLY"
                  )
                }
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="MONTHLY">Monthly</option>
                <option value="BIWEEKLY">Bi-Weekly (Every 14 days)</option>
                <option value="WEEKLY">Weekly</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
                First Installment Due Date
              </label>
              <input
                type="date"
                value={emiFirstDueDate}
                onChange={(e) => setEmiFirstDueDate(e.target.value)}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Plan Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Guarantor details or payment instructions"
              value={emiNotes}
              onChange={(e) => setEmiNotes(e.target.value)}
              className="w-full h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs"
            />
          </div>

          {/* Live Schedule Preview */}
          <div className="rounded-xl border border-[var(--border-default)] overflow-hidden">
            <div className="px-3 py-2 bg-[var(--bg-subtle)] text-xs font-bold text-[var(--text-primary)] flex justify-between">
              <span>Live Installment Schedule Preview</span>
              <span>{emiPreviewSchedule.items.length} installments (0% interest)</span>
            </div>
            {emiPreviewSchedule.remainingMinor <= 0 ? (
              <p className="p-3 text-xs text-red-600">
                Down payment must be less than the total sale amount.
              </p>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-subtle)] text-xs">
                {emiPreviewSchedule.items.map((row) => (
                  <div
                    key={row.installmentNumber}
                    className="px-3 py-2 flex items-center justify-between"
                  >
                    <span className="font-semibold">
                      Installment #{row.installmentNumber}
                    </span>
                    <span className="text-[var(--text-muted)]">
                      Due {row.dueDate}
                    </span>
                    <span className="font-bold text-[var(--text-primary)]">
                      {formatMoney(row.amountMinor, organization.currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button variant="outline" onClick={() => setEmiModalOpen(false)}>
              Cancel
            </Button>
            <Button
              loading={paying}
              disabled={emiPreviewSchedule.remainingMinor <= 0 || !emiFirstDueDate}
              onClick={() => executeFinalizeOrder(true)}
            >
              Confirm Sale & Create Plan
            </Button>
          </div>
        </div>
      </Modal>

      <ReceiptModal
        open={Boolean(completedReceipt)}
        onClose={() => setCompletedReceipt(null)}
        order={completedReceipt}
        organization={organization}
        onNewOrder={() => setCompletedReceipt(null)}
      />
    </div>
  );
}

export default function PosTerminalPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PosTerminalContent />
    </Suspense>
  );
}
