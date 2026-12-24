"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowUpDown, Download, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { downloadExcelCsv } from "@/lib/export";
import { formatDate } from "@/lib/utils";

interface MovementRow {
  id: string;
  branchName: string;
  productName: string;
  variationName: string | null;
  sku: string;
  quantity: number;
  movementType: string;
  previousQuantity: number;
  newQuantity: number;
  referenceNumber: string | null;
  performedByName: string;
  reason: string;
  createdAt: string;
}

interface ProductOption {
  id: string;
  name: string;
  sku: string;
  hasVariations: boolean;
  variations: Array<{ id: string; name: string; sku: string; stock: number }>;
}

const MOVEMENT_LABELS: Record<string, string> = {
  INITIAL_STOCK: "Initial Stock",
  STOCK_ADDITION: "Stock Addition",
  STOCK_REDUCTION: "Stock Reduction",
  STOCK_ADJUSTMENT: "Stock Adjustment",
  SALE_DEDUCTION: "Sale Deduction",
  PURCHASE_RECEIPT: "Purchase Receipt",
  INVENTORY_REQUEST_FULFILLMENT: "Request Fulfilled",
};

export default function StockMovementsPage() {
  const { branches, selectedBranchId, modulePermissions } = useWorkspace();
  const canCreate = Boolean(modulePermissions.stock_movements?.canCreate);

  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [movementType, setMovementType] = useState("ALL");
  const [page, setPage] = useState(1);

  // Manual Movement Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [branchId, setBranchId] = useState("");
  const [productId, setProductId] = useState("");
  const [variationId, setVariationId] = useState("");
  const [adjType, setAdjType] = useState<
    "STOCK_ADDITION" | "STOCK_REDUCTION" | "STOCK_ADJUSTMENT"
  >("STOCK_ADDITION");
  const [quantity, setQuantity] = useState("10");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  const loadMovements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedBranchId !== "ALL") params.set("branchId", selectedBranchId);
      if (movementType !== "ALL") params.set("movementType", movementType);
      if (search.trim()) params.set("search", search.trim());
      params.set("page", String(page));
      params.set("limit", "25");

      const res = await fetch(
        `/api/workspace/inventory/movements?${params.toString()}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load movements");
      setMovements(json.movements || []);
      setPagination(json.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load movements");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, movementType, search, page]);

  useEffect(() => {
    const t = setTimeout(loadMovements, 160);
    return () => clearTimeout(t);
  }, [loadMovements]);

  async function openManualModal() {
    setBranchId(selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id || "");
    setReason("");
    setQuantity("10");
    setModalOpen(true);
    const res = await fetch("/api/workspace/inventory/products?limit=100");
    if (res.ok) {
      const json = await res.json();
      const list: ProductOption[] = json.products || [];
      setProducts(list);
      if (list[0]) {
        setProductId(list[0].id);
        setVariationId(list[0].variations[0]?.id || "");
      }
    }
  }

  const selectedProduct = products.find((p) => p.id === productId);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/workspace/inventory/movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: branchId || undefined,
          productId,
          variationId: selectedProduct?.hasVariations ? variationId : null,
          movementType: adjType,
          quantity: Number(quantity),
          reason: reason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Stock update failed");
      toast.success(
        `Movement recorded (${json.previousQuantity} → ${json.newQuantity}).`
      );
      setModalOpen(false);
      loadMovements();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Stock update failed");
    } finally {
      setSaving(false);
    }
  }

  function exportCsv() {
    downloadExcelCsv(
      `stock-movements-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Timestamp",
        "Branch",
        "Product",
        "Variation",
        "SKU",
        "Type",
        "Delta",
        "Previous Qty",
        "New Qty",
        "Reference",
        "Staff",
        "Reason",
      ],
      movements.map((m) => [
        formatDate(m.createdAt, true),
        m.branchName,
        m.productName,
        m.variationName || "",
        m.sku,
        MOVEMENT_LABELS[m.movementType] || m.movementType,
        m.quantity,
        m.previousQuantity,
        m.newQuantity,
        m.referenceNumber || "",
        m.performedByName,
        m.reason,
      ])
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Movements"
        description="Complete audit history of initial stock, manual adjustments, purchase receipts, request fulfillments, and POS deductions."
        actions={
          <>
            <Button variant="outline" onClick={exportCsv} disabled={movements.length === 0}>
              <Download className="h-4 w-4" />
              Export Excel
            </Button>
            {canCreate && (
              <Button onClick={openManualModal}>
                <Plus className="h-4 w-4" />
                Record Movement
              </Button>
            )}
          </>
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7 relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by product, SKU, reference, or reason..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm text-[var(--text-primary)]"
              />
            </div>
            <div className="sm:col-span-5">
              <select
                value={movementType}
                onChange={(e) => {
                  setMovementType(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by movement type"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="ALL">All Movement Types</option>
                {Object.entries(MOVEMENT_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadMovements} />
      ) : movements.length === 0 ? (
        <EmptyState
          icon={<ArrowUpDown className="h-5 w-5" />}
          title="No stock movements found"
          description="Every inventory change, vendor purchase receipt, and POS sale automatically records a stock movement."
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3.5 px-5">Product / SKU</th>
                    <th className="py-3.5 px-4">Type</th>
                    <th className="py-3.5 px-4">Change</th>
                    <th className="py-3.5 px-4">Branch</th>
                    <th className="py-3.5 px-4">Reference & Reason</th>
                    <th className="py-3.5 px-5">Staff / Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {movements.map((m) => (
                    <tr key={m.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {m.productName}
                          {m.variationName ? ` (${m.variationName})` : ""}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--text-muted)]">
                          {m.sku}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            m.quantity >= 0 ? "success" : "warning"
                          }
                        >
                          {MOVEMENT_LABELS[m.movementType] || m.movementType}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p
                          className={`font-bold ${
                            m.quantity >= 0 ? "text-emerald-600" : "text-red-500"
                          }`}
                        >
                          {m.quantity >= 0 ? `+${m.quantity}` : m.quantity}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {m.previousQuantity} → {m.newQuantity}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                        {m.branchName}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {m.referenceNumber && (
                          <p className="font-mono font-semibold text-[var(--text-primary)]">
                            {m.referenceNumber}
                          </p>
                        )}
                        <p className="text-[var(--text-secondary)] max-w-xs truncate">
                          {m.reason || "—"}
                        </p>
                      </td>
                      <td className="py-3.5 px-5 text-xs">
                        <p className="font-medium text-[var(--text-primary)]">
                          {m.performedByName}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {formatDate(m.createdAt, true)}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-5 py-3 text-xs">
                <span className="text-[var(--text-muted)]">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Stock Movement"
        description="Atomically add, reduce, or adjust stock with a mandatory reason."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Select
            label="Branch"
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </Select>

          <Select
            label="Product"
            required
            value={productId}
            onChange={(e) => {
              const id = e.target.value;
              setProductId(id);
              const found = products.find((p) => p.id === id);
              setVariationId(found?.variations[0]?.id || "");
            }}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </Select>

          {selectedProduct?.hasVariations && (
            <Select
              label="Variation"
              required
              value={variationId}
              onChange={(e) => setVariationId(e.target.value)}
            >
              {selectedProduct.variations.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.sku}) — Current: {v.stock}
                </option>
              ))}
            </Select>
          )}

          <Select
            label="Movement Type"
            value={adjType}
            onChange={(e) =>
              setAdjType(
                e.target.value as
                  | "STOCK_ADDITION"
                  | "STOCK_REDUCTION"
                  | "STOCK_ADJUSTMENT"
              )
            }
          >
            <option value="STOCK_ADDITION">Stock Addition (+)</option>
            <option value="STOCK_REDUCTION">Stock Reduction (-)</option>
            <option value="STOCK_ADJUSTMENT">Set Exact Quantity (=)</option>
          </Select>

          <Input
            label={
              adjType === "STOCK_ADJUSTMENT" ? "Exact New Quantity" : "Quantity"
            }
            type="number"
            min={0}
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />

          <Input
            label="Reason"
            required
            placeholder="e.g. Stock audit reconciliation, spoilage, manual restock"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Movement
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
