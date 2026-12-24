"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Camera,
  Clock,
  Download,
  LogIn,
  LogOut,
  Printer,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { FormField, Input, Select } from "@/components/ui/form-field";
import { EmptyState, PageSkeleton } from "@/components/ui/states";
import { FaceCaptureModal } from "@/components/hr/face-capture-modal";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatDate } from "@/lib/utils";
import { downloadExcelCsv, openPrintableHtmlDocument } from "@/lib/export";

interface AttendanceRecordRow {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  branchName: string;
  attendanceDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  totalWorkingMinutes: number;
  status: string;
  method: string;
  recordedByName?: string;
  notes?: string;
}

export default function AttendancePage() {
  const { organization, user, selectedBranchId } = useWorkspace();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"daily" | "monthly" | "leaves">("daily");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [employeeFilter, setEmployeeFilter] = useState("ALL");

  const [summary, setSummary] = useState({
    presentToday: 0,
    absentToday: 0,
    lateArrivals: 0,
    onLeave: 0,
    checkedInNow: 0,
    totalWorkingHours: 0,
  });
  const [config, setConfig] = useState({
    workStartTime: "09:00",
    workEndTime: "18:00",
    lateThresholdMinutes: 15,
  });
  const [employees, setEmployees] = useState<
    Array<{ id: string; employeeCode: string; fullName: string; branchId: string }>
  >([]);
  const [dailyRecords, setDailyRecords] = useState<AttendanceRecordRow[]>([]);
  const [monthlyRecords, setMonthlyRecords] = useState<AttendanceRecordRow[]>([]);
  const [leaves, setLeaves] = useState<
    Array<{
      id: string;
      employeeName: string;
      leaveDate: string;
      leaveType: string;
      reason: string;
      approvedByName: string;
      branchName: string;
    }>
  >([]);

  // Modals
  const [kioskOpen, setKioskOpen] = useState(false);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [configModalOpen, setConfigModalOpen] = useState(false);
  const [manualEmpId, setManualEmpId] = useState("");
  const [manualAction, setManualAction] = useState<
    "CHECK_IN" | "CHECK_OUT" | "MARK_STATUS"
  >("CHECK_IN");
  const [manualStatus, setManualStatus] = useState("PRESENT");
  const [manualNotes, setManualNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ date, month });
      if (selectedBranchId && selectedBranchId !== "ALL") {
        qs.set("branchId", selectedBranchId);
      }
      if (employeeFilter !== "ALL") qs.set("employeeId", employeeFilter);

      const res = await fetch(`/api/workspace/hr/attendance?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load attendance");
      setSummary(json.summary);
      setConfig(json.attendanceConfig);
      setEmployees(json.employees || []);
      setDailyRecords(json.dailyRecords || []);
      setMonthlyRecords(json.monthlyRecords || []);
      setLeaves(json.leaves || []);
      if (json.employees?.[0]) {
        setManualEmpId((prev) => prev || json.employees[0].id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load attendance");
    } finally {
      setLoading(false);
    }
  }, [date, month, selectedBranchId, employeeFilter]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  async function submitManualAttendance(e: React.FormEvent) {
    e.preventDefault();
    if (!manualEmpId) {
      toast.error("Select an employee.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/workspace/hr/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: manualEmpId,
          branchId: selectedBranchId !== "ALL" ? selectedBranchId : undefined,
          action: manualAction,
          date,
          status: manualAction === "MARK_STATUS" ? manualStatus : undefined,
          notes: manualNotes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Attendance update failed");
      toast.success(
        `${json.record.employeeName}: ${json.actionTaken.replace(/_/g, " ")} recorded (${json.record.status}).`
      );
      setManualModalOpen(false);
      setManualNotes("");
      loadAttendance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record attendance");
    } finally {
      setSubmitting(false);
    }
  }

  async function saveAttendanceConfig(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/workspace/hr/attendance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update schedule");
      toast.success("Working hours & late arrival threshold updated.");
      setConfigModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSubmitting(false);
    }
  }

  function exportCsv() {
    const rows = tab === "monthly" ? monthlyRecords : dailyRecords;
    downloadExcelCsv(
      `ozorko-attendance-${tab === "monthly" ? month : date}.csv`,
      ["Date", "Employee ID", "Name", "Branch", "Check-In", "Check-Out", "Hours", "Status", "Method"],
      rows.map((r) => [
        r.attendanceDate,
        r.employeeCode,
        r.employeeName,
        r.branchName,
        r.checkInAt ? new Date(r.checkInAt).toLocaleTimeString() : "",
        r.checkOutAt ? new Date(r.checkOutAt).toLocaleTimeString() : "",
        (r.totalWorkingMinutes / 60).toFixed(2),
        r.status,
        r.method,
      ])
    );
  }

  if (loading && dailyRecords.length === 0 && employees.length === 0) {
    return <PageSkeleton />;
  }

  const activeRows = tab === "monthly" ? monthlyRecords : dailyRecords;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Management"
        description={`Working hours ${config.workStartTime}–${config.workEndTime} (${organization.timezone}) • Late after ${config.lateThresholdMinutes}m.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfigModalOpen(true)}
              >
                <Settings2 className="h-3.5 w-3.5" />
                Hours
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="h-3.5 w-3.5" />
              Excel CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                openPrintableHtmlDocument(
                  `${organization.name} — Attendance Report`,
                  `<h1>${organization.name} — Attendance Report (${tab === "monthly" ? month : date})</h1>
                  <div class="meta">Generated ${formatDate(new Date(), true)} • Timezone: ${organization.timezone}</div>
                  <table><thead><tr><th>Date</th><th>Employee</th><th>Check-In</th><th>Check-Out</th><th>Hours</th><th>Status</th><th>Method</th></tr></thead>
                  <tbody>${activeRows
                    .map(
                      (r) =>
                        `<tr><td>${r.attendanceDate}</td><td>${r.employeeName} (${r.employeeCode})</td><td>${r.checkInAt ? new Date(r.checkInAt).toLocaleTimeString() : "—"}</td><td>${r.checkOutAt ? new Date(r.checkOutAt).toLocaleTimeString() : "—"}</td><td>${(r.totalWorkingMinutes / 60).toFixed(1)}h</td><td>${r.status}</td><td>${r.method}</td></tr>`
                    )
                    .join("")}</tbody></table>`
                )
              }
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setManualModalOpen(true)}
            >
              <LogIn className="h-3.5 w-3.5" />
              Manual Punch
            </Button>
            <Button size="sm" onClick={() => setKioskOpen(true)}>
              <Camera className="h-4 w-4" />
              Attendance Kiosk
            </Button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Present</p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-600">
            {summary.presentToday}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Absent</p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-600">
            {summary.absentToday}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Late Arrivals</p>
          <p className="mt-1.5 text-2xl font-extrabold text-red-600">
            {summary.lateArrivals}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">On Leave</p>
          <p className="mt-1.5 text-2xl font-extrabold text-blue-600">
            {summary.onLeave}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Checked In Now</p>
          <p className="mt-1.5 text-2xl font-extrabold text-[var(--brand-text)]">
            {summary.checkedInNow}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Logged Hours</p>
          <p className="mt-1.5 text-2xl font-extrabold">
            {summary.totalWorkingHours}h
          </p>
        </Card>
      </div>

      {/* View Tabs & Filters */}
      <Card className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "daily", label: "Daily Attendance" },
              { id: "monthly", label: "Monthly History" },
              { id: "leaves", label: `Leave Records (${leaves.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === t.id
                  ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                  : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === "daily" && (
            <Input
              type="date"
              aria-label="Select attendance date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-40"
            />
          )}
          {tab === "monthly" && (
            <Input
              type="month"
              aria-label="Select attendance month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-40"
            />
          )}
          <Select
            aria-label="Filter by employee"
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="w-48"
          >
            <option value="ALL">All Employees</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName} ({e.employeeCode})
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {/* Tables */}
      <Card className="overflow-hidden">
        {tab === "leaves" ? (
          leaves.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="No leave records yet"
              description="Approved leave requests automatically appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Reason</th>
                    <th className="px-4 py-3">Approved By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {leaves.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3 font-mono text-xs">{l.leaveDate}</td>
                      <td className="px-4 py-3 font-semibold">{l.employeeName}</td>
                      <td className="px-4 py-3 text-xs">{l.branchName}</td>
                      <td className="px-4 py-3 text-xs">{l.reason}</td>
                      <td className="px-4 py-3 text-xs">{l.approvedByName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeRows.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-5 w-5" />}
            title="No attendance logs for this filter"
            description="Use the Attendance Kiosk or Manual Punch to record check-ins and check-outs."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Check-In</th>
                  <th className="px-4 py-3">Check-Out</th>
                  <th className="px-4 py-3">Hours</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {activeRows.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-mono text-xs">{r.attendanceDate}</td>
                    <td className="px-4 py-3">
                      <p className="font-bold">{r.employeeName}</p>
                      <p className="text-xs font-mono text-[var(--text-muted)]">
                        {r.employeeCode} • {r.branchName}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {r.checkInAt ? new Date(r.checkInAt).toLocaleTimeString() : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {r.checkOutAt ? new Date(r.checkOutAt).toLocaleTimeString() : "—"}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {(r.totalWorkingMinutes / 60).toFixed(1)}h
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {r.method === "CAMERA_VERIFIED" ? "Camera Kiosk" : "Manual"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          r.status === "PRESENT"
                            ? "success"
                            : r.status === "LATE"
                              ? "warning"
                              : r.status === "ABSENT"
                                ? "danger"
                                : "info"
                        }
                      >
                        {r.status.replace(/_/g, " ")}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Manual Attendance Modal */}
      <Modal
        open={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        title="Manual Attendance Action"
        description="Record authorized check-in, check-out (including overnight shifts), or manual status."
        size="md"
      >
        <form onSubmit={submitManualAttendance} className="space-y-4">
          <FormField label="Employee" required>
            <Select
              value={manualEmpId}
              onChange={(e) => setManualEmpId(e.target.value)}
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} ({e.employeeCode})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Action">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "CHECK_IN", label: "Check In", icon: LogIn },
                  { id: "CHECK_OUT", label: "Check Out", icon: LogOut },
                  ...(isAdmin
                    ? [{ id: "MARK_STATUS" as const, label: "Mark Status", icon: Clock }]
                    : []),
                ] as const
              ).map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => setManualAction(act.id)}
                    className={`flex items-center justify-center gap-1.5 h-10 rounded-xl text-xs font-semibold cursor-pointer border ${
                      manualAction === act.id
                        ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)] border-transparent"
                        : "bg-[var(--bg-canvas)] border-[var(--border-default)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {act.label}
                  </button>
                );
              })}
            </div>
          </FormField>

          {manualAction === "MARK_STATUS" && (
            <FormField label="Attendance Status">
              <Select
                value={manualStatus}
                onChange={(e) => setManualStatus(e.target.value)}
              >
                <option value="PRESENT">Present</option>
                <option value="LATE">Late</option>
                <option value="HALF_DAY">Half Day</option>
                <option value="ON_LEAVE">On Leave</option>
                <option value="ABSENT">Absent</option>
              </Select>
            </FormField>
          )}

          <FormField label="Notes (Optional)">
            <Input
              value={manualNotes}
              onChange={(e) => setManualNotes(e.target.value)}
              placeholder="e.g. Verified by branch manager"
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setManualModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Save Attendance
            </Button>
          </div>
        </form>
      </Modal>

      {/* Schedule Config Modal */}
      <Modal
        open={configModalOpen}
        onClose={() => setConfigModalOpen(false)}
        title="Working Hours & Late Threshold"
        size="sm"
      >
        <form onSubmit={saveAttendanceConfig} className="space-y-4">
          <FormField label="Work Start Time (HH:mm)">
            <Input
              type="time"
              value={config.workStartTime}
              onChange={(e) =>
                setConfig({ ...config, workStartTime: e.target.value })
              }
            />
          </FormField>
          <FormField label="Work End Time (HH:mm)">
            <Input
              type="time"
              value={config.workEndTime}
              onChange={(e) =>
                setConfig({ ...config, workEndTime: e.target.value })
              }
            />
          </FormField>
          <FormField label="Late Arrival Grace Threshold (Minutes)">
            <Input
              type="number"
              min={0}
              max={180}
              value={config.lateThresholdMinutes}
              onChange={(e) =>
                setConfig({
                  ...config,
                  lateThresholdMinutes: Number(e.target.value) || 0,
                })
              }
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfigModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Save Schedule
            </Button>
          </div>
        </form>
      </Modal>

      {/* Camera-Assisted Attendance Kiosk */}
      <FaceCaptureModal
        open={kioskOpen}
        onClose={() => setKioskOpen(false)}
        mode="KIOSK_VERIFY"
        onFallbackManual={() => setManualModalOpen(true)}
        onKioskVerify={async (employeeCode, vector) => {
          const res = await fetch("/api/workspace/hr/attendance/kiosk", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              employeeCode,
              branchId: selectedBranchId !== "ALL" ? selectedBranchId : undefined,
              vector,
            }),
          });
          const json = await res.json();
          if (res.ok && json.matched) {
            toast.success(
              `${json.employeeName} ${
                json.actionTaken === "CHECK_OUT" ? "checked out" : "checked in"
              } via kiosk.`
            );
            loadAttendance();
            return json;
          }
          return {
            matched: false,
            message: json.message || json.error || "Face verification failed.",
          };
        }}
      />
    </div>
  );
}
