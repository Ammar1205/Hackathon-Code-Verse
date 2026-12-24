"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Download,
  Eye,
  PackagePlus,
  Plus,
  Printer,
  Search,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { downloadExcelCsv, openPrintableHtmlDocument } from "@/lib/export";
import { formatDate } from "@/lib/utils";
import type {
  InventoryRequestPriority,
  InventoryRequestStatus,
} from "@/types";

interface RequestRow {
  id: string;
  requestNumber: string;
  branchName: string;
  productId: string | null;
  productName: string;
  variationName: string | null;
  requestedQuantity: number;
  receivedQuantity: number | null;
  unitName: string;
  reason: string;
  priority: InventoryRequestPriority;
  preferredVendorName: string | null;
  requestedByName: string;
  status: InventoryRequestStatus;
  adminRemarks: string;
  reviewedByName: string | null;
  reviewedAt: string | null;
  fulfilledByName: string | null;
  fulfilledAt: string | null;
  createdAt: string;
}

interface ProductOption {
  id: string;
  name: string;
  sku: string;
  unitId: string;
  unitSymbol: string;
  hasVariations: boolean;
  variations: Array<{ id: string; name: string; sku: string }>;
}

export default function InventoryRequestsPage() {
  const { organization, branches, selectedBranchId, modulePermissions } =
    useWorkspace();
  const canCreate = Boolean(modulePermissions.inventory_requests?.canCreate);

  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [canReview, setCanReview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [priorityFilter, setPriorityFilter] = useState("ALL");

  // Create Request Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [vendors, setVendors] = useState<Array<{ id: string; name: string }>>([]);
  const [reqBranchId, setReqBranchId] = useState("");
  const [reqProductId, setReqProductId] = useState("");
  const [reqVariationId, setReqVariationId] = useState("");
  const [customItemName, setCustomItemName] = useState("");
  const [requestedQuantity, setRequestedQuantity] = useState("50");
  const [priority, setPriority] = useState<InventoryRequestPriority>("MEDIUM");
  const [preferredVendorId, setPreferredVendorId] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Detail & Action Modal
  const [detailTarget, setDetailTarget] = useState<RequestRow | null>(null);
  const [actionModal, setActionModal] = useState<{
    request: RequestRow;
    action: "APPROVE" | "REJECT" | "FULFILL";
  } | null>(null);
  const [adminRemarks, setAdminRemarks] = useState("");
  const [receivedQuantity, setReceivedQuantity] = useState("0");
  const [processing, setProcessing] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedBranchId !== "ALL") params.set("branchId", selectedBranchId);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (priorityFilter !== "ALL") params.set("priority", priorityFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(
        `/api/workspace/inventory/requests?${params.toString()}`
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load requests");
      setRequests(json.requests || []);
      setPendingCount(json.pendingCount ?? 0);
      setCanReview(Boolean(json.canReview));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load requests");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, statusFilter, priorityFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadRequests, 160);
    return () => clearTimeout(t);
  }, [loadRequests]);

  async function openCreateModal() {
    setReqBranchId(
      selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id || ""
    );
    setReqProductId("");
    setReqVariationId("");
    setCustomItemName("");
    setRequestedQuantity("50");
    setPriority("MEDIUM");
    setPreferredVendorId("");
    setReason("");
    setCreateOpen(true);

    const [pRes, vRes] = await Promise.all([
      fetch("/api/workspace/inventory/products?limit=100"),
      fetch("/api/workspace/inventory/vendors"),
    ]);
    if (pRes.ok) {
      const pJson = await pRes.json();
      setProducts(pJson.products || []);
    }
    if (vRes.ok) {
      const vJson = await vRes.json();
      setVendors(vJson.vendors || []);
    }
  }

  const chosenProduct = products.find((p) => p.id === reqProductId);

  async function handleSubmitRequest(e: React.FormEvent) {
    e.preventDefault();
    const productName = chosenProduct
      ? chosenProduct.name
      : customItemName.trim();
    if (!productName) {
      toast.error("Select a product or enter a requested item name.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/workspace/inventory/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: reqBranchId || undefined,
          productId: chosenProduct ? chosenProduct.id : null,
          productName,
          variationId: chosenProduct?.hasVariations ? reqVariationId || null : null,
          requestedQuantity: Number(requestedQuantity),
          unitId: chosenProduct?.unitId || null,
          unitName: chosenProduct?.unitSymbol || "Unit",
          reason: reason.trim(),
          priority,
          preferredVendorId: preferredVendorId || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not submit request");
      toast.success(`Inventory request ${json.requestNumber} submitted.`);
      setCreateOpen(false);
      loadRequests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!actionModal) return;
    setProcessing(true);
    try {
      const res = await fetch(
        `/api/workspace/inventory/requests/${actionModal.request.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: actionModal.action,
            adminRemarks: adminRemarks.trim(),
            receivedQuantity:
              actionModal.action === "FULFILL"
                ? Number(receivedQuantity)
                : undefined,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action failed");

      const msg =
        actionModal.action === "APPROVE"
          ? "Request approved. Stock will increase once receipt is confirmed."
          : actionModal.action === "REJECT"
          ? "Request rejected."
          : `Fulfillment confirmed (${receivedQuantity} received) and stock movement logged.`;
      toast.success(msg);
      setActionModal(null);
      loadRequests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setProcessing(false);
    }
  }

  function exportExcel() {
    downloadExcelCsv(
      `inventory-requests-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Request #",
        "Product",
        "Variation",
        "Requested Qty",
        "Received Qty",
        "Unit",
        "Priority",
        "Status",
        "Branch",
        "Requested By",
        "Reason",
        "Admin Remarks",
        "Created At",
      ],
      requests.map((r) => [
        r.requestNumber,
        r.productName,
        r.variationName || "",
        r.requestedQuantity,
        r.receivedQuantity ?? "",
        r.unitName,
        r.priority,
        r.status,
        r.branchName,
        r.requestedByName,
        r.reason,
        r.adminRemarks,
        formatDate(r.createdAt, true),
      ])
    );
  }

  function printOrPdf() {
    const rows = requests
      .map(
        (r) => `
      <tr>
        <td><strong>${r.requestNumber}</strong></td>
        <td>${r.productName}${r.variationName ? ` (${r.variationName})` : ""}</td>
        <td>${r.requestedQuantity} ${r.unitName}</td>
        <td>${r.receivedQuantity ?? "—"}</td>
        <td>${r.priority}</td>
        <td><span class="badge">${r.status}</span></td>
        <td>${r.branchName}</td>
        <td>${r.requestedByName}</td>
        <td>${r.reason}</td>
      </tr>`
      )
      .join("");

    openPrintableHtmlDocument(
      `${organization.name} — Inventory Requests`,
      `<h1>${organization.name} — Inventory Requests Report</h1>
       <div class="meta">Generated on ${formatDate(new Date(), true)} • Total records: ${requests.length} • Pending: ${pendingCount}</div>
       <table>
         <thead>
           <tr>
             <th>Request #</th>
             <th>Item</th>
             <th>Requested</th>
             <th>Received</th>
             <th>Priority</th>
             <th>Status</th>
             <th>Branch</th>
             <th>Requested By</th>
             <th>Reason</th>
           </tr>
         </thead>
         <tbody>${rows}</tbody>
       </table>`
    );
  }

  function renderStatusBadge(status: InventoryRequestStatus) {
    if (status === "FULFILLED") return <Badge variant="success">Fulfilled</Badge>;
    if (status === "APPROVED") return <Badge variant="info">Approved</Badge>;
    if (status === "REJECTED") return <Badge variant="danger">Rejected</Badge>;
    return <Badge variant="warning">Pending</Badge>;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Requests"
        description="Structured stock replenishment workflow. Approval does not change stock until actual received quantity is confirmed."
        badge={
          <Badge variant={pendingCount > 0 ? "warning" : "brand"}>
            {pendingCount} pending
          </Badge>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={printOrPdf} disabled={requests.length === 0}>
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </Button>
            <Button variant="outline" size="sm" onClick={exportExcel} disabled={requests.length === 0}>
              <Download className="h-3.5 w-3.5" />
              Excel
            </Button>
            {canCreate && (
              <Button onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                Submit Request
              </Button>
            )}
          </>
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6 relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by request #, product, requester, or reason..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm"
              />
            </div>
            <div className="sm:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="FULFILLED">Fulfilled</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                aria-label="Filter by priority"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="ALL">All Priorities</option>
                <option value="URGENT">Urgent</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadRequests} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={<PackagePlus className="h-5 w-5" />}
          title="No inventory requests found"
          description="Team members can request low-stock items here for administrator review and stock-in fulfillment."
          action={
            canCreate && (
              <Button size="sm" onClick={openCreateModal}>
                <Plus className="h-4 w-4" />
                Submit First Request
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
                    <th className="py-3.5 px-5">Request #</th>
                    <th className="py-3.5 px-4">Item & Qty</th>
                    <th className="py-3.5 px-4">Branch / Requester</th>
                    <th className="py-3.5 px-4">Priority</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {requests.map((r) => (
                    <tr key={r.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3.5 px-5">
                        <p className="font-mono font-bold text-xs text-[var(--text-primary)]">
                          {r.requestNumber}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {formatDate(r.createdAt)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {r.productName}
                          {r.variationName ? ` (${r.variationName})` : ""}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Requested: <strong>{r.requestedQuantity}</strong>{" "}
                          {r.unitName}
                          {r.receivedQuantity !== null
                            ? ` • Received: ${r.receivedQuantity}`
                            : ""}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="font-medium text-[var(--text-primary)]">
                          {r.branchName}
                        </p>
                        <p className="text-[var(--text-muted)]">
                          By {r.requestedByName}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            r.priority === "URGENT"
                              ? "danger"
                              : r.priority === "HIGH"
                              ? "warning"
                              : "default"
                          }
                        >
                          {r.priority}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4">
                        {renderStatusBadge(r.status)}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            title="View request details"
                            onClick={() => setDetailTarget(r)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {canReview && r.status === "PENDING" && (
                            <>
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => {
                                  setAdminRemarks("");
                                  setActionModal({ request: r, action: "APPROVE" });
                                }}
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Reject"
                                onClick={() => {
                                  setAdminRemarks("");
                                  setActionModal({ request: r, action: "REJECT" });
                                }}
                              >
                                <XCircle className="h-4 w-4 text-red-500" />
                              </Button>
                            </>
                          )}
                          {canReview && r.status === "APPROVED" && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setReceivedQuantity(String(r.requestedQuantity));
                                setAdminRemarks("");
                                setActionModal({ request: r, action: "FULFILL" });
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Confirm Receipt
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Create Request Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Submit Inventory Request"
        description="Request stock replenishment for an existing catalog item or a new supply item."
      >
        <form onSubmit={handleSubmitRequest} className="space-y-4">
          <Select
            label="Branch"
            value={reqBranchId}
            onChange={(e) => setReqBranchId(e.target.value)}
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </Select>

          <Select
            label="Catalog Product (Optional — leave blank for new item)"
            value={reqProductId}
            onChange={(e) => {
              setReqProductId(e.target.value);
              const found = products.find((p) => p.id === e.target.value);
              setReqVariationId(found?.variations[0]?.id || "");
            }}
          >
            <option value="">-- Request a new / unlisted item --</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.sku})
              </option>
            ))}
          </Select>

          {!chosenProduct && (
            <Input
              label="Requested Item Name"
              required
              placeholder="e.g. Burger Buns, Receipt Rolls"
              value={customItemName}
              onChange={(e) => setCustomItemName(e.target.value)}
            />
          )}

          {chosenProduct?.hasVariations && (
            <Select
              label="Variation"
              value={reqVariationId}
              onChange={(e) => setReqVariationId(e.target.value)}
            >
              {chosenProduct.variations.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.sku})
                </option>
              ))}
            </Select>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Requested Quantity"
              type="number"
              min={1}
              required
              value={requestedQuantity}
              onChange={(e) => setRequestedQuantity(e.target.value)}
            />
            <Select
              label="Priority"
              value={priority}
              onChange={(e) =>
                setPriority(e.target.value as InventoryRequestPriority)
              }
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </Select>
          </div>

          <Select
            label="Preferred Vendor (Optional)"
            value={preferredVendorId}
            onChange={(e) => setPreferredVendorId(e.target.value)}
          >
            <option value="">Any approved vendor</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </Select>

          <Textarea
            label="Reason"
            required
            placeholder="e.g. Running low ahead of weekend rush"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>

      {/* Approve / Reject / Fulfill Modal */}
      <Modal
        open={Boolean(actionModal)}
        onClose={() => setActionModal(null)}
        size="sm"
        title={
          actionModal?.action === "APPROVE"
            ? `Approve ${actionModal.request.requestNumber}`
            : actionModal?.action === "REJECT"
            ? `Reject ${actionModal.request.requestNumber}`
            : `Confirm Received Stock — ${actionModal?.request.requestNumber}`
        }
        description={
          actionModal?.action === "APPROVE"
            ? "Approving marks this request ready for procurement. Stock will NOT increase until receipt is confirmed."
            : actionModal?.action === "FULFILL"
            ? "Enter the actual received quantity. This atomically updates branch stock and logs a stock movement."
            : "Provide a clear reason for rejecting this request."
        }
      >
        <form onSubmit={handleActionSubmit} className="space-y-4">
          {actionModal?.action === "FULFILL" && (
            <Input
              label="Actual Received Quantity"
              type="number"
              min={1}
              required
              value={receivedQuantity}
              onChange={(e) => setReceivedQuantity(e.target.value)}
            />
          )}
          <Textarea
            label={
              actionModal?.action === "REJECT"
                ? "Rejection Reason (Required)"
                : "Admin Remarks (Optional)"
            }
            required={actionModal?.action === "REJECT"}
            value={adminRemarks}
            onChange={(e) => setAdminRemarks(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setActionModal(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={actionModal?.action === "REJECT" ? "danger" : "primary"}
              loading={processing}
            >
              {actionModal?.action === "APPROVE"
                ? "Approve Request"
                : actionModal?.action === "REJECT"
                ? "Reject Request"
                : "Confirm & Add Stock"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget ? `Request ${detailTarget.requestNumber}` : ""}
        size="md"
      >
        {detailTarget && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center gap-2">
              {renderStatusBadge(detailTarget.status)}
              <Badge>{detailTarget.priority} Priority</Badge>
              <Badge variant="outline">{detailTarget.branchName}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-canvas)] p-3.5 border border-[var(--border-subtle)]">
              <div>
                <p className="text-[var(--text-muted)]">Item</p>
                <p className="font-bold text-[var(--text-primary)] mt-0.5">
                  {detailTarget.productName}
                  {detailTarget.variationName
                    ? ` (${detailTarget.variationName})`
                    : ""}
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Quantity</p>
                <p className="font-bold text-[var(--text-primary)] mt-0.5">
                  Requested: {detailTarget.requestedQuantity} {detailTarget.unitName}
                  {detailTarget.receivedQuantity !== null
                    ? ` / Received: ${detailTarget.receivedQuantity}`
                    : ""}
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Requested By</p>
                <p className="font-semibold mt-0.5">
                  {detailTarget.requestedByName} ({formatDate(detailTarget.createdAt, true)})
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Preferred Vendor</p>
                <p className="font-semibold mt-0.5">
                  {detailTarget.preferredVendorName || "Any"}
                </p>
              </div>
            </div>
            <div>
              <p className="text-[var(--text-muted)] mb-1">Reason</p>
              <p className="rounded-xl border border-[var(--border-subtle)] p-3 text-[var(--text-primary)]">
                {detailTarget.reason}
              </p>
            </div>
            {detailTarget.adminRemarks && (
              <div>
                <p className="text-[var(--text-muted)] mb-1">Admin Remarks</p>
                <p className="rounded-xl border border-[var(--border-subtle)] p-3 text-[var(--text-primary)]">
                  {detailTarget.adminRemarks}
                </p>
              </div>
            )}
            {detailTarget.reviewedByName && (
              <p className="text-[var(--text-muted)]">
                Reviewed by <strong>{detailTarget.reviewedByName}</strong> on{" "}
                {detailTarget.reviewedAt ? formatDate(detailTarget.reviewedAt, true) : "—"}
              </p>
            )}
            {detailTarget.fulfilledByName && (
              <p className="text-[var(--text-muted)]">
                Fulfilled by <strong>{detailTarget.fulfilledByName}</strong> on{" "}
                {detailTarget.fulfilledAt ? formatDate(detailTarget.fulfilledAt, true) : "—"}
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
