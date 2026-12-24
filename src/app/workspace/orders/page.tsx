"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Banknote,
  ClipboardList,
  Download,
  Eye,
  Printer,
  RotateCcw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { FormField, Select, Textarea } from "@/components/ui/form-field";
import { EmptyState, ErrorState, PageHeader, PageSkeleton, StatCard } from "@/components/ui/states";
import {
  ReceiptModal,
  type ReceiptOrderData,
} from "@/components/operations/receipt-modal";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney } from "@/lib/money";
import { downloadExcelCsv } from "@/lib/export";
import { formatDate } from "@/lib/utils";
import {
  ORDER_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  type OrderType,
  type PaymentMethod,
} from "@/types";

interface OrderDeskRow extends ReceiptOrderData {
  shiftNumber: string;
  itemCount: number;
  status: string;
}

export default function OrderDeskPage() {
  const { organization, user, selectedBranchId } = useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [orders, setOrders] = useState<OrderDeskRow[]>([]);
  const [summary, setSummary] = useState({
    totalOrders: 0,
    totalSalesMinor: 0,
    totalDiscountsMinor: 0,
    totalItems: 0,
  });
  const [staff, setStaff] = useState<Array<{ id: string; name: string }>>([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [range, setRange] = useState("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [orderType, setOrderType] = useState("ALL");
  const [paymentMethod, setPaymentMethod] = useState("ALL");
  const [cashierId, setCashierId] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [receiptTarget, setReceiptTarget] = useState<ReceiptOrderData | null>(null);
  const [refundTarget, setRefundTarget] = useState<OrderDeskRow | null>(null);
  const [refundMethod, setRefundMethod] = useState<"CASH" | "CARD" | "CREDIT_REVERSAL">("CASH");
  const [restockItems, setRestockItems] = useState(true);
  const [refundReason, setRefundReason] = useState("");
  const [refunding, setRefunding] = useState(false);

  async function submitRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    setRefunding(true);
    try {
      const res = await fetch(`/api/workspace/orders/${refundTarget.id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: refundReason.trim(),
          refundMethod,
          restockItems,
          idempotencyKey: `ref-${refundTarget.id}-${Date.now()}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Refund failed");
      toast.success(`Order ${json.order.orderNumber} refunded.`);
      setRefundTarget(null);
      setRefundReason("");
      loadOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Refund failed");
    } finally {
      setRefunding(false);
    }
  }

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedBranchId !== "ALL") params.set("branchId", selectedBranchId);
      if (range === "TODAY") params.set("range", "TODAY");
      if (range === "CUSTOM") {
        if (startDate) params.set("startDate", startDate);
        if (endDate) params.set("endDate", endDate);
      }
      if (orderType !== "ALL") params.set("orderType", orderType);
      if (paymentMethod !== "ALL") params.set("paymentMethod", paymentMethod);
      if (cashierId !== "ALL") params.set("cashierId", cashierId);
      if (search.trim()) params.set("search", search.trim());
      params.set("page", String(page));

      const res = await fetch(`/api/workspace/orders?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load orders");
      setOrders(json.orders || []);
      setSummary(json.summary);
      setStaff(json.staff || []);
      setPagination(json.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load orders");
    } finally {
      setLoading(false);
    }
  }, [
    selectedBranchId,
    range,
    startDate,
    endDate,
    orderType,
    paymentMethod,
    cashierId,
    search,
    page,
  ]);

  useEffect(() => {
    const t = setTimeout(loadOrders, 150);
    return () => clearTimeout(t);
  }, [loadOrders]);

  function exportCsv() {
    downloadExcelCsv(
      `order-desk-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Order #",
        "Date & Time",
        "Branch",
        "Shift",
        "Order Type",
        "Table",
        "Staff",
        "Items",
        "Subtotal",
        "Discount",
        "Total",
        "Payment",
        "Status",
      ],
      orders.map((o) => [
        o.orderNumber,
        formatDate(o.createdAt, true),
        o.branchName,
        o.shiftNumber,
        ORDER_TYPE_LABELS[o.orderType],
        o.tableNumber || "",
        o.cashierName,
        o.itemCount,
        o.subtotalMinor / 100,
        o.discountAmountMinor / 100,
        o.totalMinor / 100,
        PAYMENT_METHOD_LABELS[o.paymentMethod],
        o.status,
      ])
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Order Desk"
        description="Central ledger of finalized orders with immutable item/price snapshots, receipt printing, and exports."
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={orders.length === 0}>
            <Download className="h-4 w-4" />
            Export Orders
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Matching Orders"
          value={summary.totalOrders}
          icon={<ClipboardList className="h-4 w-4" />}
          accent
        />
        <StatCard
          label="Total Revenue"
          value={formatMoney(summary.totalSalesMinor, organization.currency)}
          icon={<Banknote className="h-4 w-4" />}
        />
        <StatCard
          label="Total Discounts"
          value={formatMoney(summary.totalDiscountsMinor, organization.currency)}
          icon={<Banknote className="h-4 w-4" />}
        />
        <StatCard
          label="Units Sold"
          value={summary.totalItems}
          icon={<ClipboardList className="h-4 w-4" />}
        />
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4 relative">
              <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search order #, table #, staff, product..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <select
                value={range}
                onChange={(e) => {
                  setRange(e.target.value);
                  setPage(1);
                }}
                aria-label="Date range"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold"
              >
                <option value="ALL">All Dates</option>
                <option value="TODAY">Today</option>
                <option value="CUSTOM">Custom Range</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <select
                value={orderType}
                onChange={(e) => {
                  setOrderType(e.target.value);
                  setPage(1);
                }}
                aria-label="Order type"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold"
              >
                <option value="ALL">All Order Types</option>
                {(Object.keys(ORDER_TYPE_LABELS) as OrderType[]).map((ot) => (
                  <option key={ot} value={ot}>
                    {ORDER_TYPE_LABELS[ot]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <select
                value={paymentMethod}
                onChange={(e) => {
                  setPaymentMethod(e.target.value);
                  setPage(1);
                }}
                aria-label="Payment method"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold"
              >
                <option value="ALL">All Payments</option>
                {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((pm) => (
                  <option key={pm} value={pm}>
                    {PAYMENT_METHOD_LABELS[pm]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <select
                value={cashierId}
                onChange={(e) => {
                  setCashierId(e.target.value);
                  setPage(1);
                }}
                aria-label="Staff member"
                className="w-full h-10 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 text-xs font-semibold"
              >
                <option value="ALL">All Staff</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {range === "CUSTOM" && (
            <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
              <label className="flex items-center gap-2">
                <span className="text-[var(--text-muted)]">From:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5"
                />
              </label>
              <label className="flex items-center gap-2">
                <span className="text-[var(--text-muted)]">To:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-9 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5"
                />
              </label>
            </div>
          )}
        </CardContent>
      </Card>

      {loading ? (
        <PageSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadOrders} />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-5 w-5" />}
          title="No orders match your filters"
          description="Finalized sales from POS Terminal will appear here with full itemized receipts."
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3.5 px-5">Order #</th>
                    <th className="py-3.5 px-4">Type / Table</th>
                    <th className="py-3.5 px-4">Staff / Shift</th>
                    <th className="py-3.5 px-4">Items</th>
                    <th className="py-3.5 px-4">Total / Payment</th>
                    <th className="py-3.5 px-5 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {orders.map((o) => (
                    <tr key={o.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3.5 px-5">
                        <p className="font-mono font-bold text-xs text-[var(--text-primary)]">
                          {o.orderNumber}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {formatDate(o.createdAt, true)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <Badge variant="brand">
                          {ORDER_TYPE_LABELS[o.orderType]}
                        </Badge>
                        {o.tableNumber && (
                          <span className="ml-1.5 font-semibold text-[var(--text-primary)]">
                            Table {o.tableNumber}
                          </span>
                        )}
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {o.branchName}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="font-semibold text-[var(--text-primary)]">
                          {o.cashierName}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--text-muted)]">
                          {o.shiftNumber}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="font-semibold">{o.itemCount} items</p>
                        <p className="text-[11px] text-[var(--text-muted)] max-w-[200px] truncate">
                          {o.items.map((i) => i.productName).join(", ")}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="font-extrabold text-[var(--text-primary)]">
                          {formatMoney(o.totalMinor, organization.currency)}
                        </p>
                        <div className="flex items-center gap-1 mt-0.5">
                          <Badge variant="outline">
                            {PAYMENT_METHOD_LABELS[o.paymentMethod]}
                          </Badge>
                          {o.status === "REFUNDED" && (
                            <Badge variant="danger">Refunded</Badge>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isAdmin && o.status === "COMPLETED" && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setRefundTarget(o);
                                setRefundMethod(
                                  o.paymentMethod === "CREDIT"
                                    ? "CREDIT_REVERSAL"
                                    : o.paymentMethod === "CARD"
                                      ? "CARD"
                                      : "CASH"
                                );
                                setRestockItems(true);
                                setRefundReason("");
                              }}
                            >
                              <RotateCcw className="h-3.5 w-3.5 text-red-500" />
                              Refund
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setReceiptTarget(o)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Details / Print
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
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
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title={`Refund Order — ${refundTarget?.orderNumber || ""}`}
        description="Preserves the original sale record, reverses revenue/receivables, and optionally restocks returned items & COGS."
        size="md"
      >
        {refundTarget && (
          <form onSubmit={submitRefund} className="space-y-4">
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 flex justify-between text-xs">
              <span>Refund Amount</span>
              <span className="font-extrabold text-red-600">
                {formatMoney(refundTarget.totalMinor, organization.currency)}
              </span>
            </div>
            <FormField label="Refund Method">
              <Select
                value={refundMethod}
                onChange={(e) =>
                  setRefundMethod(
                    e.target.value as "CASH" | "CARD" | "CREDIT_REVERSAL"
                  )
                }
              >
                <option value="CASH">Cash Refund</option>
                <option value="CARD">Card Refund (Record)</option>
                <option value="CREDIT_REVERSAL">Reverse Customer Receivable</option>
              </Select>
            </FormField>
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={restockItems}
                onChange={(e) => setRestockItems(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand-primary)]"
              />
              Return goods back into branch stock & reverse COGS
            </label>
            <FormField label="Refund Reason" required>
              <Textarea
                required
                rows={3}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Explain reason for return/refund..."
              />
            </FormField>
            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRefundTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={refunding}>
                Confirm Refund
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ReceiptModal
        open={Boolean(receiptTarget)}
        onClose={() => setReceiptTarget(null)}
        order={receiptTarget}
        organization={organization}
      />
    </div>
  );
}
