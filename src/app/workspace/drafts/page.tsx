"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  FileEdit,
  QrCode,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { ORDER_TYPE_LABELS, type OrderType } from "@/types";

interface DraftRow {
  id: string;
  draftNumber: string;
  branchName: string;
  tableNumber: string | null;
  orderType: OrderType;
  source: "POS" | "QR_MENU";
  items: Array<{
    productName: string;
    variationName: string | null;
    quantity: number;
    lineTotalMinor: number;
  }>;
  discountName: string | null;
  totalMinor: number;
  notes: string;
  status: "ACTIVE" | "FINALIZED" | "CANCELLED";
  createdByName: string;
  updatedAt: string;
}

interface PendingQrRow {
  id: string;
  referenceNumber: string;
  branchName: string;
  tableNumber: string | null;
  items: Array<{
    productName: string;
    variationName: string | null;
    quantity: number;
    lineTotalMinor: number;
  }>;
  subtotalMinor: number;
  customerNotes: string;
  createdAt: string;
}

export default function OrderDraftsPage() {
  const { organization, selectedBranchId } = useWorkspace();

  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [pendingQr, setPendingQr] = useState<PendingQrRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ACTIVE");

  const [cancelTarget, setCancelTarget] = useState<DraftRow | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const loadDrafts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedBranchId !== "ALL") params.set("branchId", selectedBranchId);
      params.set("status", statusFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/workspace/drafts?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load drafts");
      setDrafts(json.drafts || []);
      setPendingQr(json.pendingQrRequests || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load drafts");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, statusFilter, search]);

  useEffect(() => {
    const t = setTimeout(loadDrafts, 150);
    return () => clearTimeout(t);
  }, [loadDrafts]);

  async function handleCancelDraft() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/workspace/drafts/${cancelTarget.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Cancel failed");
      toast.success(`Draft ${cancelTarget.draftNumber} cancelled and table released.`);
      setCancelTarget(null);
      loadDrafts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel draft");
    } finally {
      setCancelling(false);
    }
  }

  async function reviewQrOrder(id: string, action: "ACCEPT" | "REJECT") {
    setReviewingId(id);
    try {
      const res = await fetch(`/api/workspace/digital-menu/requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Review failed");
      toast.success(
        action === "ACCEPT"
          ? "QR order merged into the table's active draft."
          : "QR order request rejected."
      );
      loadDrafts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Review failed");
    } finally {
      setReviewingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Order Drafts & Incoming QR Orders"
        description="Resume held orders in POS, manage occupied table drafts, and confirm customer QR add-on requests."
        actions={
          <Link href="/workspace/pos">
            <Button>
              Open POS Terminal
              <ArrowUpRight className="h-4 w-4" />
            </Button>
          </Link>
        }
      />

      {/* Incoming Pending QR Add-on Requests */}
      {pendingQr.length > 0 && (
        <Card className="border-amber-300 dark:border-amber-800">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                <QrCode className="h-4 w-4" />
                Pending QR Add-On Requests ({pendingQr.length})
              </CardTitle>
              <CardDescription>
                Guests scanned a QR code for a table that already has an active draft. Accept to safely merge items into the table&apos;s draft.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingQr.map((req) => (
              <div
                key={req.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4"
              >
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold">{req.referenceNumber}</span>
                    {req.tableNumber && (
                      <Badge variant="brand">Table {req.tableNumber}</Badge>
                    )}
                    <Badge variant="warning">Pending Review</Badge>
                    <span className="text-[var(--text-muted)]">
                      {formatDate(req.createdAt, true)}
                    </span>
                  </div>
                  <p className="text-[var(--text-primary)] font-medium">
                    {req.items
                      .map(
                        (i) =>
                          `${i.productName}${
                            i.variationName ? ` (${i.variationName})` : ""
                          } ×${i.quantity}`
                      )
                      .join(", ")}
                  </p>
                  {req.customerNotes && (
                    <p className="text-[var(--text-muted)]">
                      Guest Note: {req.customerNotes}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-sm font-bold text-[var(--text-primary)] mr-2">
                    {formatMoney(req.subtotalMinor, organization.currency)}
                  </span>
                  <Button
                    size="sm"
                    loading={reviewingId === req.id}
                    onClick={() => reviewQrOrder(req.id, "ACCEPT")}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Accept & Merge
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={reviewingId === req.id}
                    onClick={() => reviewQrOrder(req.id, "REJECT")}
                  >
                    <X className="h-3.5 w-3.5 text-red-500" />
                    Reject
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Search & Status Filter */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8 relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by draft #, table #, staff, or notes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm"
              />
            </div>
            <div className="sm:col-span-4">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter draft status"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="ACTIVE">Active Drafts</option>
                <option value="FINALIZED">Finalized</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="ALL">All Drafts</option>
              </select>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDrafts} />
      ) : drafts.length === 0 ? (
        <EmptyState
          icon={<FileEdit className="h-5 w-5" />}
          title="No order drafts found"
          description="Save an unfinished cart in POS Terminal or receive guest QR orders to see them here."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {drafts.map((d) => (
            <Card key={d.id} className="flex flex-col justify-between">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-sm text-[var(--text-primary)]">
                        {d.draftNumber}
                      </span>
                      {d.source === "QR_MENU" && (
                        <Badge variant="info">QR Order</Badge>
                      )}
                      {d.tableNumber && (
                        <Badge variant="brand">Table {d.tableNumber}</Badge>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1">
                      {ORDER_TYPE_LABELS[d.orderType]} • {d.branchName} •{" "}
                      {formatDate(d.updatedAt, true)}
                    </p>
                  </div>
                  <Badge
                    variant={
                      d.status === "ACTIVE"
                        ? "warning"
                        : d.status === "FINALIZED"
                        ? "success"
                        : "danger"
                    }
                  >
                    {d.status}
                  </Badge>
                </div>

                <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 space-y-1 text-xs">
                  {d.items.slice(0, 4).map((item, i) => (
                    <div key={i} className="flex justify-between gap-2">
                      <span className="truncate text-[var(--text-primary)]">
                        {item.quantity}× {item.productName}
                        {item.variationName ? ` (${item.variationName})` : ""}
                      </span>
                      <span className="font-semibold shrink-0">
                        {formatMoney(item.lineTotalMinor, organization.currency)}
                      </span>
                    </div>
                  ))}
                  {d.items.length > 4 && (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      +{d.items.length - 4} more item(s)
                    </p>
                  )}
                </div>

                {d.notes && (
                  <p className="text-xs text-[var(--text-secondary)] italic">
                    {d.notes}
                  </p>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                  <div>
                    <p className="text-[10px] uppercase font-semibold text-[var(--text-muted)]">
                      Draft Total
                    </p>
                    <p className="text-base font-bold text-[var(--text-primary)]">
                      {formatMoney(d.totalMinor, organization.currency)}
                    </p>
                  </div>

                  {d.status === "ACTIVE" && (
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Cancel draft"
                        onClick={() => setCancelTarget(d)}
                      >
                        <Trash2 className="h-4 w-4 text-red-500" />
                      </Button>
                      <Link href={`/workspace/pos?draftId=${d.id}`}>
                        <Button size="sm">
                          Open in POS
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancelDraft}
        loading={cancelling}
        title={`Cancel draft ${cancelTarget?.draftNumber}?`}
        description="Cancelling removes this held bill and releases any occupied table linked to it. Stock was not deducted."
        confirmLabel="Cancel Draft"
      />
    </div>
  );
}
