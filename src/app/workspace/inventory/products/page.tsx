"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  Banknote,
  CheckCircle2,
  Eye,
  Package,
  PackageX,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton, StatCard } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney, fromMinor } from "@/lib/money";
import { processLogoFileToDataUrl } from "@/lib/storage";
import { formatDate } from "@/lib/utils";

interface ProductVariationRow {
  id: string;
  name: string;
  sku: string;
  unitId: string;
  unitSymbol: string;
  purchasePriceMinor: number;
  salePriceMinor: number;
  minStockLevel: number;
  stock: number;
  imageUrl: string | null;
  status: "ACTIVE" | "INACTIVE";
}

interface ProductRow {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  unitId: string;
  unitName: string;
  unitSymbol: string;
  description: string;
  imageUrl: string | null;
  hasVariations: boolean;
  purchasePriceMinor: number;
  salePriceMinor: number;
  minStockLevel: number;
  stock: number;
  stockStatus: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
  variations: ProductVariationRow[];
  status: "ACTIVE" | "INACTIVE";
  createdAt: string;
}

interface VariationFormRow {
  id?: string;
  name: string;
  sku: string;
  unitId: string;
  purchasePrice: string;
  salePrice: string;
  initialStock: string;
  minStockLevel: string;
  status: "ACTIVE" | "INACTIVE";
}

interface ProductDetailData {
  product: ProductRow;
  branchStocks: Array<{
    id: string;
    branchId: string;
    branchName: string;
    variationId: string | null;
    quantity: number;
    minStockLevel: number;
  }>;
  recentMovements: Array<{
    id: string;
    branchName: string;
    variationName: string | null;
    quantity: number;
    movementType: string;
    previousQuantity: number;
    newQuantity: number;
    performedByName: string;
    reason: string;
    createdAt: string;
  }>;
}

export default function InventoryProductsPage() {
  const { organization, branches, selectedBranchId, modulePermissions } =
    useWorkspace();
  const perms = modulePermissions.products;
  const canAdjustStock = Boolean(modulePermissions.stock_movements?.canCreate);

  const [products, setProducts] = useState<ProductRow[]>([]);
  const [metrics, setMetrics] = useState({
    totalProducts: 0,
    activeProducts: 0,
    lowStockProducts: 0,
    outOfStockProducts: 0,
    purchaseValueMinor: 0,
    retailValueMinor: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    totalPages: 1,
    total: 0,
  });
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [units, setUnits] = useState<Array<{ id: string; name: string; symbol: string }>>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("ALL");
  const [stockStatus, setStockStatus] = useState("ALL");
  const [page, setPage] = useState(1);

  // Product Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [formCategoryId, setFormCategoryId] = useState("");
  const [formUnitId, setFormUnitId] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [hasVariations, setHasVariations] = useState(false);
  const [purchasePrice, setPurchasePrice] = useState("0");
  const [salePrice, setSalePrice] = useState("0");
  const [initialStock, setInitialStock] = useState("0");
  const [minStockLevel, setMinStockLevel] = useState("5");
  const [formBranchId, setFormBranchId] = useState("");
  const [variations, setVariations] = useState<VariationFormRow[]>([]);
  const [saving, setSaving] = useState(false);

  // Detail & Stock Adjust Modals
  const [detailData, setDetailData] = useState<ProductDetailData | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [stockTarget, setStockTarget] = useState<ProductRow | null>(null);
  const [stockVariationId, setStockVariationId] = useState<string>("");
  const [stockBranchId, setStockBranchId] = useState<string>("");
  const [stockType, setStockType] = useState<
    "STOCK_ADDITION" | "STOCK_REDUCTION" | "STOCK_ADJUSTMENT"
  >("STOCK_ADDITION");
  const [stockQty, setStockQty] = useState("10");
  const [stockReason, setStockReason] = useState("");
  const [savingStock, setSavingStock] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ProductRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadMeta = useCallback(async () => {
    const [catRes, unitRes] = await Promise.all([
      fetch("/api/workspace/inventory/categories"),
      fetch("/api/workspace/inventory/units"),
    ]);
    if (catRes.ok) {
      const c = await catRes.json();
      setCategories(c.categories || []);
    }
    if (unitRes.ok) {
      const u = await unitRes.json();
      setUnits(u.units || []);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedBranchId && selectedBranchId !== "ALL") {
        params.set("branchId", selectedBranchId);
      }
      if (search.trim()) params.set("search", search.trim());
      if (categoryId !== "ALL") params.set("categoryId", categoryId);
      if (stockStatus !== "ALL") params.set("stockStatus", stockStatus);
      params.set("page", String(page));
      params.set("limit", "15");

      const res = await fetch(
        `/api/workspace/inventory/products?${params.toString()}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load products");
      setProducts(json.products || []);
      setMetrics(json.metrics);
      setPagination(json.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load products");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, search, categoryId, stockStatus, page]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    const t = setTimeout(loadProducts, 160);
    return () => clearTimeout(t);
  }, [loadProducts]);

  function openCreateModal() {
    setEditing(null);
    setSku("");
    setName("");
    setFormCategoryId(categories[0]?.id || "");
    setFormUnitId(units[0]?.id || "");
    setDescription("");
    setImageUrl(null);
    setHasVariations(false);
    setPurchasePrice("0");
    setSalePrice("0");
    setInitialStock("0");
    setMinStockLevel("5");
    setFormBranchId(
      selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id || ""
    );
    setVariations([]);
    setFormOpen(true);
  }

  function openEditModal(p: ProductRow) {
    setEditing(p);
    setSku(p.sku);
    setName(p.name);
    setFormCategoryId(p.categoryId);
    setFormUnitId(p.unitId);
    setDescription(p.description);
    setImageUrl(p.imageUrl);
    setHasVariations(p.hasVariations);
    setPurchasePrice(String(fromMinor(p.purchasePriceMinor)));
    setSalePrice(String(fromMinor(p.salePriceMinor)));
    setInitialStock(String(p.stock));
    setMinStockLevel(String(p.minStockLevel));
    setFormBranchId(
      selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id || ""
    );
    setVariations(
      p.variations.map((v) => ({
        id: v.id,
        name: v.name,
        sku: v.sku,
        unitId: v.unitId,
        purchasePrice: String(fromMinor(v.purchasePriceMinor)),
        salePrice: String(fromMinor(v.salePriceMinor)),
        initialStock: String(v.stock),
        minStockLevel: String(v.minStockLevel),
        status: v.status,
      }))
    );
    setFormOpen(true);
  }

  function addVariationRow() {
    setVariations((prev) => [
      ...prev,
      {
        name: "",
        sku: sku ? `${sku}-V${prev.length + 1}` : "",
        unitId: formUnitId || units[0]?.id || "",
        purchasePrice: "0",
        salePrice: "0",
        initialStock: "0",
        minStockLevel: "5",
        status: "ACTIVE",
      },
    ]);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await processLogoFileToDataUrl(file);
      setImageUrl(dataUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Image upload failed");
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!formCategoryId || !formUnitId) {
      toast.error("Create and select a product category and unit first.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        sku: sku.trim().toUpperCase(),
        name: name.trim(),
        categoryId: formCategoryId,
        unitId: formUnitId,
        description: description.trim(),
        imageUrl,
        hasVariations,
        purchasePrice: Number(purchasePrice) || 0,
        salePrice: Number(salePrice) || 0,
        initialStock: Number(initialStock) || 0,
        minStockLevel: Number(minStockLevel) || 0,
        branchId: formBranchId || null,
        variations: hasVariations
          ? variations.map((v) => ({
              id: v.id,
              name: v.name.trim(),
              sku: v.sku.trim().toUpperCase(),
              unitId: v.unitId || formUnitId,
              purchasePrice: Number(v.purchasePrice) || 0,
              salePrice: Number(v.salePrice) || 0,
              initialStock: Number(v.initialStock) || 0,
              minStockLevel: Number(v.minStockLevel) || 0,
              status: v.status,
            }))
          : [],
      };

      const url = editing
        ? `/api/workspace/inventory/products/${editing.id}`
        : "/api/workspace/inventory/products";
      const method = editing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save product");

      toast.success(editing ? "Product updated." : "Product created with initial stock.");
      setFormOpen(false);
      loadProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save product");
    } finally {
      setSaving(false);
    }
  }

  async function openProductDetail(productId: string) {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/workspace/inventory/products/${productId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load details");
      setDetailData(json);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load details");
    } finally {
      setLoadingDetail(false);
    }
  }

  async function toggleStatus(p: ProductRow) {
    const nextStatus = p.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      const res = await fetch(`/api/workspace/inventory/products/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Status update failed");
      toast.success(`${p.name} is now ${nextStatus.toLowerCase()}.`);
      loadProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Status toggle failed");
    }
  }

  async function handleStockAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!stockTarget) return;
    setSavingStock(true);
    try {
      const res = await fetch("/api/workspace/inventory/movements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: stockBranchId || undefined,
          productId: stockTarget.id,
          variationId: stockTarget.hasVariations ? stockVariationId : null,
          movementType: stockType,
          quantity: Number(stockQty),
          reason: stockReason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Stock adjustment failed");
      toast.success(
        `Stock updated: ${json.previousQuantity} → ${json.newQuantity}`
      );
      setStockTarget(null);
      loadProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Stock adjustment failed");
    } finally {
      setSavingStock(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/workspace/inventory/products/${deleteTarget.id}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Delete failed");
      toast.success(`Product "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      loadProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete product");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Products & Inventory"
        description="Manage simple products, multi-variation SKUs, pricing, and branch-level stock quantities."
        actions={
          perms?.canCreate && (
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Add Product
            </Button>
          )
        }
      />

      {/* 6 Inventory KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        <StatCard
          label="Total Products"
          value={metrics.totalProducts}
          icon={<Package className="h-4 w-4" />}
          accent
        />
        <StatCard
          label="Active"
          value={metrics.activeProducts}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <StatCard
          label="Low Stock"
          value={metrics.lowStockProducts}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <StatCard
          label="Out of Stock"
          value={metrics.outOfStockProducts}
          icon={<PackageX className="h-4 w-4" />}
        />
        <StatCard
          label="Purchase Value"
          value={formatMoney(metrics.purchaseValueMinor, organization.currency)}
          icon={<Banknote className="h-4 w-4" />}
        />
        <StatCard
          label="Retail Value"
          value={formatMoney(metrics.retailValueMinor, organization.currency)}
          icon={<Banknote className="h-4 w-4" />}
        />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by product name, SKU, or variation..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by category"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="ALL">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <select
                value={stockStatus}
                onChange={(e) => {
                  setStockStatus(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by stock status"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="ALL">All Stock Levels</option>
                <option value="IN_STOCK">In Stock</option>
                <option value="LOW_STOCK">Low Stock</option>
                <option value="OUT_OF_STOCK">Out of Stock</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadProducts} />
      ) : products.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title="No products found"
          description="Add your first product or adjust your search and stock filters."
          action={
            perms?.canCreate && (
              <Button size="sm" onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                Add Product
              </Button>
            )
          }
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3.5 px-5">Product / SKU</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4">Pricing</th>
                    <th className="py-3.5 px-4">Branch Stock</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          {p.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              className="h-10 w-10 rounded-xl border border-[var(--border-default)] object-cover shrink-0"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand-text)]">
                              <Package className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--text-primary)] truncate">
                              {p.name}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] font-mono text-[var(--text-muted)]">
                                {p.sku}
                              </span>
                              {p.hasVariations && (
                                <Badge variant="brand">
                                  {p.variations.length} variations
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                        {p.categoryName}
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Unit: {p.unitSymbol}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {p.hasVariations && p.variations.length > 0 ? (
                          <div>
                            <p className="font-semibold text-[var(--text-primary)]">
                              From{" "}
                              {formatMoney(
                                Math.min(...p.variations.map((v) => v.salePriceMinor)),
                                organization.currency
                              )}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Up to{" "}
                              {formatMoney(
                                Math.max(...p.variations.map((v) => v.salePriceMinor)),
                                organization.currency
                              )}
                            </p>
                          </div>
                        ) : (
                          <div>
                            <p className="font-semibold text-[var(--text-primary)]">
                              {formatMoney(p.salePriceMinor, organization.currency)}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Cost:{" "}
                              {formatMoney(p.purchasePriceMinor, organization.currency)}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-[var(--text-primary)]">
                            {p.stock}
                          </span>
                          <Badge
                            variant={
                              p.stockStatus === "OUT_OF_STOCK"
                                ? "danger"
                                : p.stockStatus === "LOW_STOCK"
                                ? "warning"
                                : "success"
                            }
                          >
                            {p.stockStatus === "OUT_OF_STOCK"
                              ? "Out"
                              : p.stockStatus === "LOW_STOCK"
                              ? "Low"
                              : "In Stock"}
                          </Badge>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={p.status} />
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="View product details"
                            onClick={() => openProductDetail(p.id)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {canAdjustStock && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Adjust stock"
                              onClick={() => {
                                setStockTarget(p);
                                setStockVariationId(p.variations[0]?.id || "");
                                setStockBranchId(
                                  selectedBranchId !== "ALL"
                                    ? selectedBranchId
                                    : branches[0]?.id || ""
                                );
                                setStockType("STOCK_ADDITION");
                                setStockQty("10");
                                setStockReason("");
                              }}
                            >
                              <ArrowUpDown className="h-4 w-4 text-[var(--brand-text)]" />
                            </Button>
                          )}
                          {perms?.canEdit && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Edit product"
                                onClick={() => openEditModal(p)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                title={
                                  p.status === "ACTIVE" ? "Deactivate" : "Activate"
                                }
                                onClick={() => toggleStatus(p)}
                              >
                                <Power
                                  className={`h-4 w-4 ${
                                    p.status === "ACTIVE"
                                      ? "text-emerald-600"
                                      : "text-red-500"
                                  }`}
                                />
                              </Button>
                            </>
                          )}
                          {perms?.canDelete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Delete product"
                              onClick={() => setDeleteTarget(p)}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-5 py-3 text-xs">
                <span className="text-[var(--text-muted)]">
                  Page {pagination.page} of {pagination.totalPages} ({pagination.total} items)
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

      {/* Create / Edit Product Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        size="xl"
        title={editing ? `Edit ${editing.name}` : "Add New Product"}
        description="Configure simple product details or enable variations (e.g., Small/Medium/Large or Single/Pack/Box)."
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Product Name"
              required
              placeholder="e.g. Chicken Pizza or Binder Clips"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              label="Unique SKU"
              required
              placeholder="e.g. PIZ-CHK or STA-CLIP"
              value={sku}
              onChange={(e) => setSku(e.target.value.toUpperCase())}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Category"
              required
              value={formCategoryId}
              onChange={(e) => setFormCategoryId(e.target.value)}
            >
              <option value="">Select category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              label="Default Unit"
              required
              value={formUnitId}
              onChange={(e) => setFormUnitId(e.target.value)}
            >
              <option value="">Select unit</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.symbol})
                </option>
              ))}
            </Select>
            <Select
              label="Initial Stock Branch"
              value={formBranchId}
              onChange={(e) => setFormBranchId(e.target.value)}
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-8">
              <Textarea
                label="Description (Optional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="sm:col-span-4 space-y-2">
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                Product Image
              </p>
              <div className="flex items-center gap-3">
                {imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageUrl}
                    alt="Product"
                    className="h-14 w-14 rounded-xl border border-[var(--border-default)] object-cover"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                    <Upload className="h-5 w-5" />
                  </div>
                )}
                <div className="space-y-1">
                  <label className="inline-flex h-8 items-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold cursor-pointer hover:bg-[var(--bg-subtle)]">
                    Upload
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={handleImageUpload}
                    />
                  </label>
                  {imageUrl && (
                    <button
                      type="button"
                      onClick={() => setImageUrl(null)}
                      className="block text-[11px] text-red-500 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Toggle Variations */}
          <div className="flex items-center justify-between rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] px-4 py-3">
            <div>
              <p className="text-xs font-bold text-[var(--text-primary)]">
                This product has multiple variations
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Enable for sizes (Small/Medium/Large) or packaging tiers (Single/Pack of 12/Box of 100). Each variation tracks its own SKU, price, and stock.
              </p>
            </div>
            <input
              type="checkbox"
              checked={hasVariations}
              onChange={(e) => {
                setHasVariations(e.target.checked);
                if (e.target.checked && variations.length === 0) {
                  addVariationRow();
                }
              }}
              className="h-4 w-4 accent-[var(--brand-primary)] cursor-pointer"
            />
          </div>

          {!hasVariations ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Input
                label={`Purchase Price (${organization.currency})`}
                type="number"
                min={0}
                step="0.01"
                required
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
              />
              <Input
                label={`Sale Price (${organization.currency})`}
                type="number"
                min={0}
                step="0.01"
                required
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
              />
              {!editing && (
                <Input
                  label="Initial Stock"
                  type="number"
                  min={0}
                  value={initialStock}
                  onChange={(e) => setInitialStock(e.target.value)}
                />
              )}
              <Input
                label="Min Stock Alert"
                type="number"
                min={0}
                value={minStockLevel}
                onChange={(e) => setMinStockLevel(e.target.value)}
              />
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  Product Variations ({variations.length})
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={addVariationRow}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Variation
                </Button>
              </div>

              <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                {variations.map((v, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-3 grid grid-cols-2 sm:grid-cols-7 gap-2 items-end"
                  >
                    <Input
                      label="Name"
                      required
                      placeholder="e.g. Large"
                      value={v.name}
                      onChange={(e) => {
                        const copy = [...variations];
                        copy[idx].name = e.target.value;
                        setVariations(copy);
                      }}
                    />
                    <Input
                      label="SKU"
                      required
                      value={v.sku}
                      onChange={(e) => {
                        const copy = [...variations];
                        copy[idx].sku = e.target.value.toUpperCase();
                        setVariations(copy);
                      }}
                    />
                    <Select
                      label="Unit"
                      value={v.unitId}
                      onChange={(e) => {
                        const copy = [...variations];
                        copy[idx].unitId = e.target.value;
                        setVariations(copy);
                      }}
                    >
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.symbol}
                        </option>
                      ))}
                    </Select>
                    <Input
                      label="Cost"
                      type="number"
                      min={0}
                      value={v.purchasePrice}
                      onChange={(e) => {
                        const copy = [...variations];
                        copy[idx].purchasePrice = e.target.value;
                        setVariations(copy);
                      }}
                    />
                    <Input
                      label="Sale Price"
                      type="number"
                      min={0}
                      value={v.salePrice}
                      onChange={(e) => {
                        const copy = [...variations];
                        copy[idx].salePrice = e.target.value;
                        setVariations(copy);
                      }}
                    />
                    <Input
                      label={v.id ? "Min Alert" : "Init Stock"}
                      type="number"
                      min={0}
                      value={v.id ? v.minStockLevel : v.initialStock}
                      onChange={(e) => {
                        const copy = [...variations];
                        if (v.id) copy[idx].minStockLevel = e.target.value;
                        else copy[idx].initialStock = e.target.value;
                        setVariations(copy);
                      }}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={variations.length <= 1}
                      onClick={() =>
                        setVariations(variations.filter((_, i) => i !== idx))
                      }
                    >
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save Product Changes" : "Create Product"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Stock Adjustment Modal */}
      <Modal
        open={Boolean(stockTarget)}
        onClose={() => setStockTarget(null)}
        size="sm"
        title={`Adjust Stock — ${stockTarget?.name}`}
        description="Every stock change is atomically logged in Stock Movements."
      >
        <form onSubmit={handleStockAdjust} className="space-y-4">
          <Select
            label="Branch"
            value={stockBranchId}
            onChange={(e) => setStockBranchId(e.target.value)}
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </Select>

          {stockTarget?.hasVariations && (
            <Select
              label="Variation"
              required
              value={stockVariationId}
              onChange={(e) => setStockVariationId(e.target.value)}
            >
              {stockTarget.variations.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.sku}) — Stock: {v.stock}
                </option>
              ))}
            </Select>
          )}

          <Select
            label="Movement Type"
            value={stockType}
            onChange={(e) =>
              setStockType(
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
              stockType === "STOCK_ADJUSTMENT"
                ? "New Exact Stock Quantity"
                : "Quantity"
            }
            type="number"
            min={0}
            required
            value={stockQty}
            onChange={(e) => setStockQty(e.target.value)}
          />

          <Input
            label="Reason"
            required
            placeholder="e.g. Morning restock, damaged items, physical count"
            value={stockReason}
            onChange={(e) => setStockReason(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setStockTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingStock}>
              Record Movement
            </Button>
          </div>
        </form>
      </Modal>

      {/* Product Detail Modal */}
      <Modal
        open={Boolean(detailData) || loadingDetail}
        onClose={() => setDetailData(null)}
        size="lg"
        title={detailData?.product.name || "Loading product details..."}
        description={
          detailData
            ? `SKU: ${detailData.product.sku} • Category: ${detailData.product.categoryName}`
            : undefined
        }
      >
        {detailData && (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[var(--bg-canvas)] p-3 border border-[var(--border-subtle)]">
                <p className="text-[var(--text-muted)]">Status</p>
                <div className="mt-1">
                  <StatusBadge status={detailData.product.status} />
                </div>
              </div>
              <div className="rounded-xl bg-[var(--bg-canvas)] p-3 border border-[var(--border-subtle)]">
                <p className="text-[var(--text-muted)]">Unit</p>
                <p className="mt-1 font-bold text-sm">
                  {detailData.product.unitName} ({detailData.product.unitSymbol})
                </p>
              </div>
              <div className="rounded-xl bg-[var(--bg-canvas)] p-3 border border-[var(--border-subtle)]">
                <p className="text-[var(--text-muted)]">Sale Price</p>
                <p className="mt-1 font-bold text-sm">
                  {formatMoney(
                    detailData.product.salePriceMinor,
                    organization.currency
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--bg-canvas)] p-3 border border-[var(--border-subtle)]">
                <p className="text-[var(--text-muted)]">Purchase Price</p>
                <p className="mt-1 font-bold text-sm">
                  {formatMoney(
                    detailData.product.purchasePriceMinor,
                    organization.currency
                  )}
                </p>
              </div>
            </div>

            {detailData.product.hasVariations && (
              <div>
                <p className="font-bold text-sm text-[var(--text-primary)] mb-2">
                  Variations
                </p>
                <div className="space-y-1.5">
                  {detailData.product.variations.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3.5 py-2"
                    >
                      <div>
                        <span className="font-semibold">{v.name}</span>{" "}
                        <span className="font-mono text-[var(--text-muted)]">
                          ({v.sku})
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span>
                          Sale:{" "}
                          <strong>
                            {formatMoney(v.salePriceMinor, organization.currency)}
                          </strong>
                        </span>
                        <StatusBadge status={v.status} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="font-bold text-sm text-[var(--text-primary)] mb-2">
                Recent Stock Movements
              </p>
              {detailData.recentMovements.length === 0 ? (
                <p className="text-[var(--text-muted)]">No movements logged yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-52 overflow-y-auto">
                  {detailData.recentMovements.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3 py-2"
                    >
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">
                          {m.movementType.replace(/_/g, " ")}{" "}
                          {m.variationName ? `(${m.variationName})` : ""}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {m.branchName} • {m.performedByName} • {m.reason}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`font-bold ${
                            m.quantity >= 0 ? "text-emerald-600" : "text-red-500"
                          }`}
                        >
                          {m.quantity >= 0 ? `+${m.quantity}` : m.quantity} (
                          {m.previousQuantity} → {m.newQuantity})
                        </p>
                        <p className="text-[10px] text-[var(--text-muted)]">
                          {formatDate(m.createdAt, true)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title={`Delete "${deleteTarget?.name}"?`}
        description="Products with historical orders cannot be deleted to preserve sales history. Deactivate them instead."
        confirmLabel="Delete Product"
      />
    </div>
  );
}
