"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Clock,
  Eye,
  Lock,
  PlayCircle,
  Receipt,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { EmptyState, ErrorState, PageHeader, PageSkeleton, StatCard } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney, toMinor } from "@/lib/money";
import { formatDate } from "@/lib/utils";

interface ShiftSummary {
  id: string;
  shiftNumber: string;
  branchId: string;
  branchName: string;
  status: "OPEN" | "CLOSED";
  openedByName: string;
  openedAt: string;
  openingCashMinor: number;
  openingNotes: string;
  totalSalesMinor: number;
  totalOrders: number;
  cashSalesMinor: number;
  cardSalesMinor: number;
  creditSalesMinor: number;
  emiSalesMinor: number;
  totalDiscountsMinor: number;
  averageOrderValueMinor: number;
  expectedCashMinor: number;
  activeDraftsCount: number;
}

interface ClosedShiftRow {
  id: string;
  shiftNumber: string;
  openedByName: string;
  openedAt: string;
  openingCashMinor: number;
  closedByName: string | null;
  closedAt: string | null;
  closingNotes: string;
  expectedCashMinor: number;
  actualCountedCashMinor: number | null;
  cashDifferenceMinor: number | null;
  closingReport: {
    totalSalesMinor: number;
    totalOrders: number;
    cashSalesMinor: number;
    cardSalesMinor: number;
    creditSalesMinor: number;
    emiSalesMinor: number;
    totalDiscountsMinor: number;
    averageOrderValueMinor: number;
    carriedForwardDraftCount: number;
  } | null;
}

function formatDuration(openedAtIso: string, endIso?: string | null) {
  const start = new Date(openedAtIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  const diffMin = Math.max(0, Math.floor((end - start) / 60000));
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return `${hrs}h ${mins}m`;
}

export default function ShiftsPage() {
  const { organization, branches, selectedBranchId, modulePermissions } =
    useWorkspace();
  const perms = modulePermissions.shift_management;

  const activeBranchId =
    selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id || "";

  const [branchName, setBranchName] = useState("");
  const [activeShift, setActiveShift] = useState<ShiftSummary | null>(null);
  const [previousShifts, setPreviousShifts] = useState<ClosedShiftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Open Shift Modal
  const [openModal, setOpenModal] = useState(false);
  const [openingCash, setOpeningCash] = useState("10000");
  const [openingNotes, setOpeningNotes] = useState("");
  const [opening, setOpening] = useState(false);

  // Close Shift Modal
  const [closeModal, setCloseModal] = useState(false);
  const [actualCountedCash, setActualCountedCash] = useState("0");
  const [closingNotes, setClosingNotes] = useState("");
  const [carryForwardDrafts, setCarryForwardDrafts] = useState(false);
  const [closing, setClosing] = useState(false);

  // View Closed Report Modal
  const [reportTarget, setReportTarget] = useState<ClosedShiftRow | null>(null);

  const loadShifts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = activeBranchId
        ? `?branchId=${encodeURIComponent(activeBranchId)}`
        : "";
      const res = await fetch(`/api/workspace/shifts${qs}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load shifts");
      setBranchName(json.branchName || "");
      setActiveShift(json.activeShift || null);
      setPreviousShifts(json.previousShifts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load shifts");
    } finally {
      setLoading(false);
    }
  }, [activeBranchId]);

  useEffect(() => {
    loadShifts();
  }, [loadShifts]);

  async function handleOpenShift(e: React.FormEvent) {
    e.preventDefault();
    setOpening(true);
    try {
      const res = await fetch("/api/workspace/shifts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: activeBranchId || undefined,
          openingCash: Number(openingCash) || 0,
          openingNotes: openingNotes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not open shift");
      toast.success(`Shift ${json.shiftNumber} is now open for ${branchName}.`);
      setOpenModal(false);
      loadShifts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to open shift");
    } finally {
      setOpening(false);
    }
  }

  async function handleCloseShift(e: React.FormEvent) {
    e.preventDefault();
    if (!activeShift) return;
    if (activeShift.activeDraftsCount > 0 && !carryForwardDrafts) {
      toast.error(
        "Resolve outstanding active drafts or confirm carrying them forward before closing."
      );
      return;
    }

    setClosing(true);
    try {
      const res = await fetch(`/api/workspace/shifts/${activeShift.id}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actualCountedCash: Number(actualCountedCash) || 0,
          closingNotes: closingNotes.trim(),
          carryForwardDrafts,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not close shift");
      toast.success("Shift closed and permanent closing report saved.");
      setCloseModal(false);
      loadShifts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to close shift");
    } finally {
      setClosing(false);
    }
  }

  if (loading) return <PageSkeleton />;
  if (error) return <ErrorState message={error} onRetry={loadShifts} />;

  const countedMinor = toMinor(Number(actualCountedCash) || 0);
  const liveDiffMinor = activeShift
    ? countedMinor - activeShift.expectedCashMinor
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shift Management"
        description={`Branch shift operations and cash reconciliation for ${branchName || "active branch"}. Shifts support up to 24 hours and do not auto-close at midnight.`}
        badge={
          activeShift ? (
            <Badge variant="success">Shift Open • {activeShift.shiftNumber}</Badge>
          ) : (
            <Badge variant="warning">No Active Shift</Badge>
          )
        }
        actions={
          activeShift
            ? perms?.canEdit && (
                <Button
                  variant="danger"
                  onClick={() => {
                    setActualCountedCash(
                      String(activeShift.expectedCashMinor / 100)
                    );
                    setClosingNotes("");
                    setCarryForwardDrafts(false);
                    setCloseModal(true);
                  }}
                >
                  <Lock className="h-4 w-4" />
                  Close Shift
                </Button>
              )
            : perms?.canCreate && (
                <Button onClick={() => setOpenModal(true)}>
                  <PlayCircle className="h-4 w-4" />
                  Open New Shift
                </Button>
              )
        }
      />

      {activeShift ? (
        <div className="space-y-5">
          <Card className="border-[var(--brand-border)]">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[var(--brand-text)]" />
                  Active Shift — {activeShift.shiftNumber}
                </CardTitle>
                <CardDescription>
                  Opened by <strong>{activeShift.openedByName}</strong> at{" "}
                  {formatDate(activeShift.openedAt, true)} • Duration:{" "}
                  <strong>{formatDuration(activeShift.openedAt)}</strong>
                </CardDescription>
              </div>
              <Badge variant="brand">
                Opening Cash:{" "}
                {formatMoney(activeShift.openingCashMinor, organization.currency)}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <StatCard
                  label="Shift Sales"
                  value={formatMoney(
                    activeShift.totalSalesMinor,
                    organization.currency
                  )}
                  sublabel={`Avg order: ${formatMoney(
                    activeShift.averageOrderValueMinor,
                    organization.currency
                  )}`}
                  icon={<Banknote className="h-4 w-4" />}
                  accent
                />
                <StatCard
                  label="Total Orders"
                  value={activeShift.totalOrders}
                  sublabel={`${activeShift.activeDraftsCount} active drafts`}
                  icon={<Receipt className="h-4 w-4" />}
                />
                <StatCard
                  label="Expected Drawer Cash"
                  value={formatMoney(
                    activeShift.expectedCashMinor,
                    organization.currency
                  )}
                  sublabel={`Opening + ${formatMoney(
                    activeShift.cashSalesMinor,
                    organization.currency
                  )} cash`}
                  icon={<Banknote className="h-4 w-4" />}
                />
                <StatCard
                  label="Discounts Given"
                  value={formatMoney(
                    activeShift.totalDiscountsMinor,
                    organization.currency
                  )}
                  sublabel="Server-validated promos"
                  icon={<Clock className="h-4 w-4" />}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                {[
                  { label: "Cash Sales", val: activeShift.cashSalesMinor },
                  { label: "Card Sales", val: activeShift.cardSalesMinor },
                  { label: "Credit Sales", val: activeShift.creditSalesMinor },
                  { label: "EMI Sales", val: activeShift.emiSalesMinor },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
                  >
                    <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {m.label}
                    </p>
                    <p className="text-sm font-bold text-[var(--text-primary)] mt-1">
                      {formatMoney(m.val, organization.currency)}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      ) : (
        <EmptyState
          icon={<Clock className="h-6 w-6" />}
          title="No active shift for this branch"
          description="Open a shift to enable POS checkout finalization for this branch. Browsing products and saving drafts remain available."
          action={
            perms?.canCreate && (
              <Button onClick={() => setOpenModal(true)}>
                <PlayCircle className="h-4 w-4" />
                Open Shift Now
              </Button>
            )
          }
        />
      )}

      {/* Previous Closed Shifts */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Previous Shifts & Permanent Closing Reports</CardTitle>
            <CardDescription>
              Closed shift figures are locked and permanently stored for branch accountability.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {previousShifts.length === 0 ? (
            <div className="p-6">
              <EmptyState
                compact
                icon={<Clock className="h-5 w-5" />}
                title="No closed shifts yet"
                description="Completed shift closing reports will appear here."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="py-3.5 px-5">Shift #</th>
                    <th className="py-3.5 px-4">Window</th>
                    <th className="py-3.5 px-4">Orders / Sales</th>
                    <th className="py-3.5 px-4">Cash Reconciliation</th>
                    <th className="py-3.5 px-5 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
                  {previousShifts.map((s) => (
                    <tr key={s.id} className="hover:bg-[var(--bg-subtle)]/40">
                      <td className="py-3.5 px-5">
                        <p className="font-mono font-bold text-xs text-[var(--text-primary)]">
                          {s.shiftNumber}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Opened by {s.openedByName}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)]">
                        <p>{formatDate(s.openedAt, true)}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Closed: {s.closedAt ? formatDate(s.closedAt, true) : "—"} (
                          {formatDuration(s.openedAt, s.closedAt)})
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="font-bold text-[var(--text-primary)]">
                          {formatMoney(
                            s.closingReport?.totalSalesMinor ?? 0,
                            organization.currency
                          )}
                        </p>
                        <p className="text-[var(--text-muted)]">
                          {s.closingReport?.totalOrders ?? 0} orders
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p>
                          Counted:{" "}
                          <strong>
                            {formatMoney(
                              s.actualCountedCashMinor ?? 0,
                              organization.currency
                            )}
                          </strong>
                        </p>
                        <p
                          className={`text-[11px] font-semibold ${
                            (s.cashDifferenceMinor ?? 0) === 0
                              ? "text-emerald-600"
                              : (s.cashDifferenceMinor ?? 0) > 0
                              ? "text-sky-600"
                              : "text-red-500"
                          }`}
                        >
                          Diff:{" "}
                          {(s.cashDifferenceMinor ?? 0) >= 0 ? "+" : ""}
                          {formatMoney(
                            s.cashDifferenceMinor ?? 0,
                            organization.currency
                          )}
                        </p>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setReportTarget(s)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View Report
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Open Shift Modal */}
      <Modal
        open={openModal}
        onClose={() => setOpenModal(false)}
        size="sm"
        title="Open Branch Shift"
        description={`Start a new cashier shift for ${branchName}.`}
      >
        <form onSubmit={handleOpenShift} className="space-y-4">
          <Input
            label={`Opening Cash Drawer Amount (${organization.currency})`}
            type="number"
            min={0}
            required
            value={openingCash}
            onChange={(e) => setOpeningCash(e.target.value)}
          />
          <Textarea
            label="Opening Notes (Optional)"
            placeholder="e.g. Morning float verified"
            value={openingNotes}
            onChange={(e) => setOpeningNotes(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={opening}>
              Open Shift
            </Button>
          </div>
        </form>
      </Modal>

      {/* Close Shift Reconciliation Modal */}
      <Modal
        open={closeModal}
        onClose={() => setCloseModal(false)}
        size="md"
        title={`Close Shift — ${activeShift?.shiftNumber}`}
        description="Verify live payment totals and reconcile physical cash drawer before locking this shift."
      >
        {activeShift && (
          <form onSubmit={handleCloseShift} className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-canvas)] p-3.5 border border-[var(--border-subtle)] text-xs">
              <div>
                <p className="text-[var(--text-muted)]">Total Sales</p>
                <p className="font-bold text-sm">
                  {formatMoney(activeShift.totalSalesMinor, organization.currency)}
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Total Orders</p>
                <p className="font-bold text-sm">{activeShift.totalOrders}</p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Cash Sales</p>
                <p className="font-semibold">
                  {formatMoney(activeShift.cashSalesMinor, organization.currency)}
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Card Sales</p>
                <p className="font-semibold">
                  {formatMoney(activeShift.cardSalesMinor, organization.currency)}
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Discounts</p>
                <p className="font-semibold">
                  {formatMoney(
                    activeShift.totalDiscountsMinor,
                    organization.currency
                  )}
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Expected Drawer Cash</p>
                <p className="font-bold text-[var(--brand-text)]">
                  {formatMoney(
                    activeShift.expectedCashMinor,
                    organization.currency
                  )}
                </p>
              </div>
            </div>

            {activeShift.activeDraftsCount > 0 && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 space-y-2">
                <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    There are <strong>{activeShift.activeDraftsCount}</strong>{" "}
                    outstanding active draft order(s) in this branch. Resolve them in Order Drafts or explicitly carry them forward.
                  </span>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={carryForwardDrafts}
                    onChange={(e) => setCarryForwardDrafts(e.target.checked)}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  Carry forward open drafts to the next shift
                </label>
              </div>
            )}

            <Input
              label={`Actual Counted Cash (${organization.currency})`}
              type="number"
              min={0}
              step="0.01"
              required
              value={actualCountedCash}
              onChange={(e) => setActualCountedCash(e.target.value)}
            />

            <div className="rounded-xl border border-[var(--border-default)] px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                Cash Variance (Counted - Expected)
              </span>
              <span
                className={`font-bold ${
                  liveDiffMinor === 0
                    ? "text-emerald-600"
                    : liveDiffMinor > 0
                    ? "text-sky-600"
                    : "text-red-500"
                }`}
              >
                {liveDiffMinor >= 0 ? "+" : ""}
                {formatMoney(liveDiffMinor, organization.currency)}
              </span>
            </div>

            <Textarea
              label="Closing Notes (Optional)"
              placeholder="Note any cash variance or shift handover details..."
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
            />

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <Button variant="outline" onClick={() => setCloseModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={closing}>
                Confirm & Lock Shift
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Closed Shift Permanent Report Modal */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title={`Closing Report — ${reportTarget?.shiftNumber}`}
        size="md"
      >
        {reportTarget && reportTarget.closingReport && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[var(--bg-canvas)] p-4 border border-[var(--border-subtle)]">
              <div>
                <p className="text-[var(--text-muted)]">Opened By</p>
                <p className="font-semibold">{reportTarget.openedByName}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {formatDate(reportTarget.openedAt, true)}
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)]">Closed By</p>
                <p className="font-semibold">{reportTarget.closedByName}</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {reportTarget.closedAt
                    ? formatDate(reportTarget.closedAt, true)
                    : "—"}
                </p>
              </div>
            </div>

            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              {[
                ["Total Sales", formatMoney(reportTarget.closingReport.totalSalesMinor, organization.currency)],
                ["Total Orders", String(reportTarget.closingReport.totalOrders)],
                ["Average Order Value", formatMoney(reportTarget.closingReport.averageOrderValueMinor, organization.currency)],
                ["Cash Sales", formatMoney(reportTarget.closingReport.cashSalesMinor, organization.currency)],
                ["Card Sales", formatMoney(reportTarget.closingReport.cardSalesMinor, organization.currency)],
                ["Credit Sales", formatMoney(reportTarget.closingReport.creditSalesMinor, organization.currency)],
                ["EMI Sales", formatMoney(reportTarget.closingReport.emiSalesMinor, organization.currency)],
                ["Total Discounts", formatMoney(reportTarget.closingReport.totalDiscountsMinor, organization.currency)],
                ["Opening Cash", formatMoney(reportTarget.openingCashMinor, organization.currency)],
                ["Expected Cash", formatMoney(reportTarget.expectedCashMinor, organization.currency)],
                ["Actual Counted Cash", formatMoney(reportTarget.actualCountedCashMinor ?? 0, organization.currency)],
                ["Cash Difference", formatMoney(reportTarget.cashDifferenceMinor ?? 0, organization.currency)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <span className="text-[var(--text-muted)]">{k}</span>
                  <span className="font-semibold text-[var(--text-primary)]">{v}</span>
                </div>
              ))}
            </div>

            {reportTarget.closingNotes && (
              <div className="rounded-xl border border-[var(--border-subtle)] p-3">
                <p className="text-[var(--text-muted)] mb-1">Closing Notes</p>
                <p>{reportTarget.closingNotes}</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
