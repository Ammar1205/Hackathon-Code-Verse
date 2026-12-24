"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Plus,
  Printer,
  Trash2,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton, StatCard } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney, fromMinor } from "@/lib/money";
import { openPrintableHtmlDocument } from "@/lib/export";
import { formatDate } from "@/lib/utils";
import type { PurchasePaymentStatus } from "@/types";

interface ReceiptItemRow {
  productId: string;
  productName: string;
  variationName: string | null;
  sku: string;
  quantity: number;
  purchasePriceMinor: number;
  lineTotalMinor: number;
}

interface PurchaseReceiptRow {
  id: string;
  receiptReference: string;
  branchName: string;
  receiptDate: string;
  items: ReceiptItemRow[];
  totalAmountMinor: number;
  paidAmountMinor: number;
  paymentStatus: PurchasePaymentStatus;
  status: "DRAFT" | "CONFIRMED";
  confirmedAt: string | null;
  confirmedByName: string | null;
  financialEventRef: string | null;
  notes: string;
  createdByName: string;
}

interface VendorDetailResponse {
  vendor: {
    id: string;
    name: string;
    companyName: string;
    phone: string;
    email: string;
    address: string;
    contactPerson: string;
    notes: string;
    outstandingBalanceMinor: number;
    totalPurchaseMinor: number;
    status: string;
  };
  suppliedProducts: Array<{
    productName: string;
    sku: string;
    totalQty: number;
    lastPriceMinor: number;
  }>;
  receipts: PurchaseReceiptRow[];
}

interface ProductOption {
  id: string;
  name: string;
  sku: string;
  hasVariations: boolean;
  purchasePriceMinor: number;
  variations: Array<{
    id: string;
    name: string;
    sku: string;
    purchasePriceMinor: number;
  }>;
}

export default function VendorDetailPage() {
  const params = useParams<{ id: string }>();
  const vendorId = params.id;
  const { organization, branches, selectedBranchId, modulePermissions } =
    useWorkspace();
  const perms = modulePermissions.vendors;

  const [detail, setDetail] = useState<VendorDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  // Create Purchase Receipt Modal
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [branchId, setBranchId] = useState("");
  const [receiptRef, setReceiptRef] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<PurchasePaymentStatus>("PAID");
  const [paidAmount, setPaidAmount] = useState("0");
  const [confirmImmediately, setConfirmImmediately] = useState(true);
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<
    Array<{
      productId: string;
      variationId: string;
      quantity: string;
      purchasePrice: string;
    }>
  >([]);
  const [savingReceipt, setSavingReceipt] = useState(false);

  // Vendor Payable Settlement Modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<"CASH" | "CARD" | "BANK_TRANSFER" | "OTHER">("CASH");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payingVendor, setPayingVendor] = useState(false);

  async function handleVendorPay(e: React.FormEvent) {
    e.preventDefault();
    setPayingVendor(true);
    try {
      const res = await fetch(`/api/workspace/inventory/vendors/${vendorId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id,
          amount: Number(payAmount),
          paymentMethod: payMethod,
          paymentReference: payRef.trim(),
          idempotencyKey: `vndp-${vendorId}-${Date.now()}`,
          notes: payNotes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Payment failed");
      toast.success(`Vendor payment ${json.payment.receiptNumber} recorded.`);
      setPayModalOpen(false);
      loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Payment failed");
    } finally {
      setPayingVendor(false);
    }
  }

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/workspace/inventory/vendors/${vendorId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load vendor");
      setDetail(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load vendor");
    } finally {
      setLoading(false);
    }
  }, [vendorId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  async function openNewReceiptModal() {
    setBranchId(
      selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id || ""
    );
    setReceiptRef(`PO-${Date.now().toString().slice(-6)}`);
    setPaymentStatus("PAID");
    setPaidAmount("0");
    setConfirmImmediately(true);
    setNotes("");
    setReceiptModalOpen(true);

    const res = await fetch("/api/workspace/inventory/products?limit=100");
    if (res.ok) {
      const json = await res.json();
      const list: ProductOption[] = json.products || [];
      setProducts(list);
      if (list[0]) {
        const firstVar = list[0].variations[0];
        setLines([
          {
            productId: list[0].id,
            variationId: firstVar?.id || "",
            quantity: "20",
            purchasePrice: String(
              fromMinor(firstVar ? firstVar.purchasePriceMinor : list[0].purchasePriceMinor)
            ),
          },
        ]);
      } else {
        setLines([]);
      }
    }
  }

  function addLine() {
    if (!products[0]) return;
    const firstVar = products[0].variations[0];
    setLines((prev) => [
      ...prev,
      {
        productId: products[0].id,
        variationId: firstVar?.id || "",
        quantity: "10",
        purchasePrice: String(
          fromMinor(firstVar ? firstVar.purchasePriceMinor : products[0].purchasePriceMinor)
        ),
      },
    ]);
  }

  async function handleCreateReceipt(e: React.FormEvent) {
    e.preventDefault();
    if (lines.length === 0) {
      toast.error("Add at least one line item.");
      return;
    }
    setSavingReceipt(true);
    try {
      const res = await fetch("/api/workspace/inventory/purchase-receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendorId,
          branchId: branchId || undefined,
          receiptReference: receiptRef.trim(),
          paymentStatus,
          paidAmount: paymentStatus === "PARTIAL" ? Number(paidAmount) : undefined,
          confirmImmediately,
          notes: notes.trim(),
          items: lines.map((l) => {
            const p = products.find((item) => item.id === l.productId);
            return {
              productId: l.productId,
              variationId: p?.hasVariations ? l.variationId || null : null,
              quantity: Number(l.quantity),
              purchasePrice: Number(l.purchasePrice),
            };
          }),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save receipt");
      toast.success(
        confirmImmediately
          ? `Purchase receipt ${json.receiptReference} confirmed and stock updated.`
          : `Draft receipt ${json.receiptReference} saved.`
      );
      setReceiptModalOpen(false);
      loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create receipt");
    } finally {
      setSavingReceipt(false);
    }
  }

  async function confirmReceipt(receiptId: string) {
    setConfirmingId(receiptId);
    try {
      const res = await fetch(
        `/api/workspace/inventory/purchase-receipts/${receiptId}/confirm`,
        { method: "POST" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Confirmation failed");
      toast.success("Purchase receipt confirmed! Branch stock & movements updated.");
      loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Confirmation failed");
    } finally {
      setConfirmingId(null);
    }
  }

  function printReceipt(r: PurchaseReceiptRow) {
    if (!detail) return;
    const rows = r.items
      .map(
        (i) => `
      <tr>
        <td>${i.productName}${i.variationName ? ` (${i.variationName})` : ""}</td>
        <td>${i.sku}</td>
        <td class="right">${i.quantity}</td>
        <td class="right">${formatMoney(i.purchasePriceMinor, organization.currency)}</td>
        <td class="right"><strong>${formatMoney(i.lineTotalMinor, organization.currency)}</strong></td>
      </tr>`
      )
      .join("");

    openPrintableHtmlDocument(
      `Purchase Receipt ${r.receiptReference}`,
      `<h1>${organization.name} — Vendor Purchase Receipt</h1>
       <div class="meta">
         Reference: <strong>${r.receiptReference}</strong> • Vendor: <strong>${detail.vendor.name}</strong> • Branch: ${r.branchName}<br/>
         Date: ${formatDate(r.receiptDate, true)} • Status: ${r.status} • Payment: ${r.paymentStatus}
         ${r.financialEventRef ? ` • Finance Ref: ${r.financialEventRef}` : ""}
       </div>
       <table>
         <thead>
           <tr><th>Item</th><th>SKU</th><th class="right">Qty</th><th class="right">Unit Cost</th><th class="right">Total</th></tr>
         </thead>
         <tbody>${rows}</tbody>
       </table>
       <h2 style="text-align:right;margin-top:14px;">Total Purchase: ${formatMoney(
         r.totalAmountMinor,
         organization.currency
       )}</h2>`
    );
  }

  if (loading) return <PageSkeleton />;
  if (error || !detail) {
    return (
      <ErrorState
        message={error || "Vendor not found"}
        onRetry={loadDetail}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/workspace/inventory/vendors"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Vendors
        </Link>

        <PageHeader
          title={detail.vendor.name}
          description={`${detail.vendor.companyName || "Supplier"} • ${detail.vendor.phone}${detail.vendor.email ? ` • ${detail.vendor.email}` : ""}`}
          badge={<StatusBadge status={detail.vendor.status} />}
          actions={
            perms?.canCreate && (
              <div className="flex items-center gap-2">
                {detail.vendor.outstandingBalanceMinor > 0 && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      setPayAmount(String(detail.vendor.outstandingBalanceMinor / 100));
                      setPayMethod("BANK_TRANSFER");
                      setPayRef("");
                      setPayNotes("");
                      setPayModalOpen(true);
                    }}
                  >
                    Record Payable Payment
                  </Button>
                )}
                <Button onClick={openNewReceiptModal}>
                  <Plus className="h-4 w-4" />
                  New Purchase Receipt
                </Button>
              </div>
            )
          }
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          label="Total Purchase Value"
          value={formatMoney(detail.vendor.totalPurchaseMinor, organization.currency)}
          sublabel="Confirmed vendor receipts"
          icon={<Truck className="h-5 w-5" />}
          accent
        />
        <StatCard
          label="Outstanding Payable"
          value={formatMoney(
            detail.vendor.outstandingBalanceMinor,
            organization.currency
          )}
          sublabel="Unpaid or partial receipts"
          icon={<Truck className="h-5 w-5" />}
        />
        <StatCard
          label="Products Supplied"
          value={detail.suppliedProducts.length}
          sublabel={`${detail.receipts.length} purchase receipts`}
          icon={<Truck className="h-5 w-5" />}
        />
      </div>

      {/* Purchase Receipts List */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Purchase Receipts & Stock-In History</CardTitle>
            <CardDescription>
              Confirming a purchase receipt increases branch stock, logs stock movements, and creates a finance event reference.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {detail.receipts.length === 0 ? (
            <div className="p-6">
              <EmptyState
                compact
                icon={<Truck className="h-5 w-5" />}
                title="No purchase receipts yet"
                description="Record your first vendor purchase receipt to receive stock into a branch."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3.5 px-5">Reference</th>
                    <th className="py-3.5 px-4">Branch & Date</th>
                    <th className="py-3.5 px-4">Items</th>
                    <th className="py-3.5 px-4">Total / Payment</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {detail.receipts.map((r) => (
                    <tr key={r.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3.5 px-5">
                        <p className="font-mono font-bold text-xs text-[var(--text-primary)]">
                          {r.receiptReference}
                        </p>
                        {r.financialEventRef && (
                          <p className="text-[10px] font-mono text-[var(--text-muted)]">
                            {r.financialEventRef}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="font-medium text-[var(--text-primary)]">
                          {r.branchName}
                        </p>
                        <p className="text-[var(--text-muted)]">
                          {formatDate(r.receiptDate)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                        {r.items
                          .map(
                            (i) =>
                              `${i.productName}${i.variationName ? ` (${i.variationName})` : ""} ×${i.quantity}`
                          )
                          .join(", ")}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="font-bold text-[var(--text-primary)]">
                          {formatMoney(r.totalAmountMinor, organization.currency)}
                        </p>
                        <Badge
                          variant={
                            r.paymentStatus === "PAID"
                              ? "success"
                              : r.paymentStatus === "PARTIAL"
                              ? "warning"
                              : "danger"
                          }
                          className="mt-1"
                        >
                          {r.paymentStatus}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={r.status === "CONFIRMED" ? "success" : "warning"}
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {r.status === "DRAFT" && perms?.canEdit && (
                            <Button
                              size="sm"
                              loading={confirmingId === r.id}
                              onClick={() => confirmReceipt(r.id)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Confirm Stock-In
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => printReceipt(r)}
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Supplied Products */}
      {detail.suppliedProducts.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Products Supplied by {detail.vendor.name}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {detail.suppliedProducts.map((sp) => (
              <div
                key={sp.sku}
                className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs"
              >
                <p className="font-semibold text-[var(--text-primary)]">
                  {sp.productName}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {sp.sku} • Total Qty: {sp.totalQty} • Last Cost:{" "}
                  {formatMoney(sp.lastPriceMinor, organization.currency)}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Create Purchase Receipt Modal */}
      <Modal
        open={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        size="xl"
        title="New Vendor Purchase Receipt"
        description="Record incoming vendor stock separate from customer sales."
      >
        <form onSubmit={handleCreateReceipt} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Receiving Branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </Select>
            <Input
              label="Receipt Reference"
              required
              value={receiptRef}
              onChange={(e) => setReceiptRef(e.target.value.toUpperCase())}
            />
            <Select
              label="Payment Status"
              value={paymentStatus}
              onChange={(e) =>
                setPaymentStatus(e.target.value as PurchasePaymentStatus)
              }
            >
              <option value="PAID">Paid</option>
              <option value="PARTIAL">Partial</option>
              <option value="UNPAID">Unpaid</option>
            </Select>
          </div>

          {paymentStatus === "PARTIAL" && (
            <Input
              label={`Paid Amount (${organization.currency})`}
              type="number"
              min={0}
              value={paidAmount}
              onChange={(e) => setPaidAmount(e.target.value)}
            />
          )}

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[var(--text-primary)]">
                Line Items ({lines.length})
              </p>
              <Button type="button" variant="secondary" size="sm" onClick={addLine}>
                <Plus className="h-3.5 w-3.5" />
                Add Item
              </Button>
            </div>

            {lines.map((line, idx) => {
              const prod = products.find((p) => p.id === line.productId);
              return (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3"
                >
                  <div className="sm:col-span-4">
                    <Select
                      label="Product"
                      value={line.productId}
                      onChange={(e) => {
                        const copy = [...lines];
                        const nextProd = products.find(
                          (p) => p.id === e.target.value
                        );
                        copy[idx].productId = e.target.value;
                        copy[idx].variationId = nextProd?.variations[0]?.id || "";
                        copy[idx].purchasePrice = String(
                          fromMinor(
                            nextProd?.variations[0]?.purchasePriceMinor ??
                              nextProd?.purchasePriceMinor ??
                              0
                          )
                        );
                        setLines(copy);
                      }}
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="sm:col-span-3">
                    {prod?.hasVariations ? (
                      <Select
                        label="Variation"
                        value={line.variationId}
                        onChange={(e) => {
                          const copy = [...lines];
                          copy[idx].variationId = e.target.value;
                          setLines(copy);
                        }}
                      >
                        {prod.variations.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Input label="Variation" disabled value="Standard" />
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <Input
                      label="Qty"
                      type="number"
                      min={1}
                      required
                      value={line.quantity}
                      onChange={(e) => {
                        const copy = [...lines];
                        copy[idx].quantity = e.target.value;
                        setLines(copy);
                      }}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <Input
                      label="Unit Cost"
                      type="number"
                      min={0}
                      step="0.01"
                      required
                      value={line.purchasePrice}
                      onChange={(e) => {
                        const copy = [...lines];
                        copy[idx].purchasePrice = e.target.value;
                        setLines(copy);
                      }}
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={lines.length <= 1}
                      onClick={() =>
                        setLines(lines.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <Textarea
            label="Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={confirmImmediately}
              onChange={(e) => setConfirmImmediately(e.target.checked)}
              className="h-4 w-4 accent-[var(--brand-primary)]"
            />
            Confirm immediately and add quantities to branch stock
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              variant="outline"
              onClick={() => setReceiptModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={savingReceipt}>
              {confirmImmediately ? "Save & Confirm Receipt" : "Save Draft"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title={`Pay Vendor — ${detail.vendor.name}`}
        description="Reduces Accounts Payable and posts Dr Accounts Payable / Cr Cash or Bank when Finance is enabled."
        size="md"
      >
        <form onSubmit={handleVendorPay} className="space-y-4">
          <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 flex justify-between text-xs">
            <span>Outstanding Payable</span>
            <span className="font-extrabold text-amber-600">
              {formatMoney(detail.vendor.outstandingBalanceMinor, organization.currency)}
            </span>
          </div>
          <Input
            label={`Payment Amount (${organization.currency})`}
            type="number"
            step="0.01"
            min={0.01}
            max={detail.vendor.outstandingBalanceMinor / 100}
            required
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
          />
          <Select
            label="Payment Method"
            value={payMethod}
            onChange={(e) =>
              setPayMethod(
                e.target.value as "CASH" | "CARD" | "BANK_TRANSFER" | "OTHER"
              )
            }
          >
            <option value="CASH">Cash</option>
            <option value="BANK_TRANSFER">Bank Transfer (Record)</option>
            <option value="CARD">Card</option>
            <option value="OTHER">Other</option>
          </Select>
          <Input
            label="Reference (Optional)"
            placeholder="Cheque / transfer ref"
            value={payRef}
            onChange={(e) => setPayRef(e.target.value)}
          />
          <Textarea
            label="Notes"
            value={payNotes}
            onChange={(e) => setPayNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPayModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={payingVendor}>
              Confirm Vendor Payment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
