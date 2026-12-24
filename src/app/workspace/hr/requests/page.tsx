"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Check, Clock, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { FormField, Input, Select, Textarea } from "@/components/ui/form-field";
import { EmptyState, PageSkeleton } from "@/components/ui/states";
import { useWorkspace } from "@/components/providers/workspace-provider";
import {
  ATTENDANCE_REQUEST_TYPE_LABELS,
  type AttendanceRequestType,
} from "@/types";

interface AttendanceReqRow {
  id: string;
  requestNumber: string;
  employeeName: string;
  employeeCode: string;
  branchName: string;
  requestType: AttendanceRequestType;
  date: string;
  requestedTime: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedByName: string;
  reviewRemarks: string;
  createdAt: string;
}

interface OvertimeReqRow {
  id: string;
  requestNumber: string;
  employeeName: string;
  employeeCode: string;
  branchName: string;
  date: string;
  requestedHours: number;
  approvedHours: number;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedByName: string;
  reviewRemarks: string;
  createdAt: string;
}

export default function HrRequestsPage() {
  const { selectedBranchId } = useWorkspace();

  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [tab, setTab] = useState<"attendance" | "overtime">("attendance");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [summary, setSummary] = useState({
    pendingAttendance: 0,
    pendingOvertime: 0,
    approvedOvertimeHours: 0,
  });
  const [employees, setEmployees] = useState<
    Array<{ id: string; fullName: string; employeeCode: string }>
  >([]);
  const [attendanceRequests, setAttendanceRequests] = useState<AttendanceReqRow[]>(
    []
  );
  const [overtimeRequests, setOvertimeRequests] = useState<OvertimeReqRow[]>([]);

  // Submit Modal
  const [createKind, setCreateKind] = useState<"ATTENDANCE" | "OVERTIME" | null>(
    null
  );
  const [employeeId, setEmployeeId] = useState("");
  const [reqType, setReqType] =
    useState<AttendanceRequestType>("ATTENDANCE_CORRECTION");
  const [reqDate, setReqDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reqTime, setReqTime] = useState("09:00");
  const [otHours, setOtHours] = useState("2");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  // Review Modal
  const [reviewTarget, setReviewTarget] = useState<{
    id: string;
    kind: "ATTENDANCE" | "OVERTIME";
    requestNumber: string;
    employeeName: string;
    requestedHours?: number;
    action: "APPROVE" | "REJECT";
  } | null>(null);
  const [approvedHours, setApprovedHours] = useState("");
  const [reviewRemarks, setReviewRemarks] = useState("");

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedBranchId && selectedBranchId !== "ALL") {
        qs.set("branchId", selectedBranchId);
      }
      if (statusFilter !== "ALL") qs.set("status", statusFilter);

      const res = await fetch(`/api/workspace/hr/requests?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load requests");
      setIsAdmin(Boolean(json.isAdmin));
      setSummary(json.summary);
      setEmployees(json.employees || []);
      setAttendanceRequests(json.attendanceRequests || []);
      setOvertimeRequests(json.overtimeRequests || []);
      if (json.employees?.[0]) {
        setEmployeeId((prev) => prev || json.employees[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load requests");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, statusFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  async function submitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!createKind) return;
    setSaving(true);
    try {
      const payload =
        createKind === "OVERTIME"
          ? {
              kind: "OVERTIME",
              employeeId: employeeId || undefined,
              date: reqDate,
              requestedHours: Number(otHours),
              reason: reason.trim(),
            }
          : {
              kind: "ATTENDANCE",
              employeeId: employeeId || undefined,
              requestType: reqType,
              date: reqDate,
              requestedTime: reqType === "LEAVE_REQUEST" ? "" : reqTime,
              reason: reason.trim(),
            };

      const res = await fetch("/api/workspace/hr/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not submit request");
      toast.success(`Request ${json.requestNumber} submitted.`);
      setCreateKind(null);
      setReason("");
      loadRequests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSaving(false);
    }
  }

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/workspace/hr/requests/${reviewTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: reviewTarget.kind,
          action: reviewTarget.action,
          approvedHours:
            reviewTarget.kind === "OVERTIME" && reviewTarget.action === "APPROVE"
              ? Number(approvedHours) || reviewTarget.requestedHours
              : undefined,
          reviewRemarks: reviewRemarks.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Review failed");
      toast.success(
        `${reviewTarget.requestNumber} ${reviewTarget.action.toLowerCase()}d.`
      );
      setReviewTarget(null);
      setReviewRemarks("");
      loadRequests();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Review failed");
    } finally {
      setSaving(false);
    }
  }

  if (loading && attendanceRequests.length === 0 && overtimeRequests.length === 0) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance & Overtime Requests"
        description="Submit and review attendance corrections, missing punches, leave requests, and overtime hours."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCreateKind("ATTENDANCE")}
            >
              <Plus className="h-3.5 w-3.5" />
              Attendance / Leave Request
            </Button>
            <Button size="sm" onClick={() => setCreateKind("OVERTIME")}>
              <Plus className="h-3.5 w-3.5" />
              Overtime Request
            </Button>
          </div>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">
            Pending Attendance & Leave Requests
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-600">
            {summary.pendingAttendance}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">
            Pending Overtime Requests
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-600">
            {summary.pendingOvertime}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">
            Approved Overtime Hours
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-[var(--brand-text)]">
            {summary.approvedOvertimeHours}h
          </p>
          <p className="text-[11px] text-[var(--text-muted)]">
            Recorded as approved hours (payroll is confirmed separately)
          </p>
        </Card>
      </div>

      {/* Tabs & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("attendance")}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === "attendance"
                ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            Attendance & Leave ({attendanceRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("overtime")}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === "overtime"
                ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            Overtime Requests ({overtimeRequests.length})
          </button>
        </div>

        <Select
          aria-label="Filter status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-40"
        >
          <option value="ALL">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </Select>
      </div>

      {/* Tables */}
      <Card className="overflow-hidden">
        {tab === "attendance" ? (
          attendanceRequests.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="No attendance or leave requests"
              description="Submitted corrections, missing punches, and leave requests appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Ref #</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Date / Time</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Status</th>
                    {isAdmin && <th className="px-4 py-3 text-right">Review</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {attendanceRequests.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 font-mono text-xs font-bold">
                        {r.requestNumber}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{r.employeeName}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {r.employeeCode}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {ATTENDANCE_REQUEST_TYPE_LABELS[r.requestType]}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {r.date} {r.requestedTime}
                      </td>
                      <td className="px-4 py-3 text-xs max-w-[260px]">
                        <p>{r.reason}</p>
                        {r.reviewRemarks && (
                          <p className="text-[var(--text-muted)] mt-0.5">
                            Remark: {r.reviewRemarks}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            r.status === "APPROVED"
                              ? "success"
                              : r.status === "REJECTED"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {r.status}
                        </Badge>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          {r.status === "PENDING" && (
                            <div className="inline-flex gap-1.5">
                              <Button
                                size="sm"
                                onClick={() => {
                                  setReviewTarget({
                                    id: r.id,
                                    kind: "ATTENDANCE",
                                    requestNumber: r.requestNumber,
                                    employeeName: r.employeeName,
                                    action: "APPROVE",
                                  });
                                  setReviewRemarks("");
                                }}
                              >
                                <Check className="h-3.5 w-3.5" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setReviewTarget({
                                    id: r.id,
                                    kind: "ATTENDANCE",
                                    requestNumber: r.requestNumber,
                                    employeeName: r.employeeName,
                                    action: "REJECT",
                                  });
                                  setReviewRemarks("");
                                }}
                              >
                                <X className="h-3.5 w-3.5" />
                                Reject
                              </Button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : overtimeRequests.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-5 w-5" />}
            title="No overtime requests"
            description="Overtime claims appear here for supervisor approval."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Ref #</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Hours</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Status</th>
                  {isAdmin && <th className="px-4 py-3 text-right">Review</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {overtimeRequests.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono text-xs font-bold">
                      {r.requestNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{r.employeeName}</p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {r.employeeCode}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{r.date}</td>
                    <td className="px-4 py-3 text-xs font-bold">
                      {r.requestedHours}h
                      {r.status === "APPROVED" && (
                        <span className="text-emerald-600 ml-1">
                          ({r.approvedHours}h approved)
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs max-w-[260px]">
                      <p>{r.reason}</p>
                      {r.reviewRemarks && (
                        <p className="text-[var(--text-muted)] mt-0.5">
                          Remark: {r.reviewRemarks}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          r.status === "APPROVED"
                            ? "success"
                            : r.status === "REJECTED"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {r.status}
                      </Badge>
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        {r.status === "PENDING" && (
                          <div className="inline-flex gap-1.5">
                            <Button
                              size="sm"
                              onClick={() => {
                                setReviewTarget({
                                  id: r.id,
                                  kind: "OVERTIME",
                                  requestNumber: r.requestNumber,
                                  employeeName: r.employeeName,
                                  requestedHours: r.requestedHours,
                                  action: "APPROVE",
                                });
                                setApprovedHours(String(r.requestedHours));
                                setReviewRemarks("");
                              }}
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setReviewTarget({
                                  id: r.id,
                                  kind: "OVERTIME",
                                  requestNumber: r.requestNumber,
                                  employeeName: r.employeeName,
                                  action: "REJECT",
                                });
                                setReviewRemarks("");
                              }}
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </Button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Submit Request Modal */}
      <Modal
        open={Boolean(createKind)}
        onClose={() => setCreateKind(null)}
        title={
          createKind === "OVERTIME"
            ? "Submit Overtime Request"
            : "Submit Attendance / Leave Request"
        }
        size="md"
      >
        <form onSubmit={submitRequest} className="space-y-4">
          {isAdmin && employees.length > 0 && (
            <FormField label="Employee" required>
              <Select
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          {createKind === "ATTENDANCE" && (
            <FormField label="Request Type">
              <Select
                value={reqType}
                onChange={(e) =>
                  setReqType(e.target.value as AttendanceRequestType)
                }
              >
                {Object.entries(ATTENDANCE_REQUEST_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Date" required>
              <Input
                type="date"
                required
                value={reqDate}
                onChange={(e) => setReqDate(e.target.value)}
              />
            </FormField>
            {createKind === "OVERTIME" ? (
              <FormField label="Overtime Hours" required>
                <Input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={24}
                  required
                  value={otHours}
                  onChange={(e) => setOtHours(e.target.value)}
                />
              </FormField>
            ) : reqType !== "LEAVE_REQUEST" ? (
              <FormField label="Requested Time">
                <Input
                  type="time"
                  value={reqTime}
                  onChange={(e) => setReqTime(e.target.value)}
                />
              </FormField>
            ) : null}
          </div>

          <FormField label="Reason" required>
            <Textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain the attendance correction, leave, or overtime work..."
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateKind(null)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Submit Request
            </Button>
          </div>
        </form>
      </Modal>

      {/* Review Modal */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`${reviewTarget?.action === "APPROVE" ? "Approve" : "Reject"} ${reviewTarget?.requestNumber || ""}`}
        description={
          reviewTarget
            ? `${reviewTarget.employeeName} — ${
                reviewTarget.kind === "OVERTIME"
                  ? "Approving records overtime hours only without automatically generating salary payments."
                  : "Approving updates the employee's attendance or leave record automatically."
              }`
            : ""
        }
        size="sm"
      >
        <form onSubmit={submitReview} className="space-y-4">
          {reviewTarget?.kind === "OVERTIME" &&
            reviewTarget.action === "APPROVE" && (
              <FormField label="Approved Overtime Hours" required>
                <Input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={24}
                  required
                  value={approvedHours}
                  onChange={(e) => setApprovedHours(e.target.value)}
                />
              </FormField>
            )}
          <FormField
            label="Review Remarks"
            required={reviewTarget?.action === "REJECT"}
          >
            <Textarea
              rows={3}
              required={reviewTarget?.action === "REJECT"}
              value={reviewRemarks}
              onChange={(e) => setReviewRemarks(e.target.value)}
              placeholder="Add approval notes or rejection reason..."
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReviewTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={reviewTarget?.action === "REJECT" ? "danger" : "primary"}
              loading={saving}
            >
              Confirm {reviewTarget?.action === "APPROVE" ? "Approval" : "Rejection"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
