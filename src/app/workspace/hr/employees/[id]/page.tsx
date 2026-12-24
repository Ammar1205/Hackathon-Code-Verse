"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  Clock,
  Edit3,
  ShieldCheck,
  Trash2,
  UserPlus,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { FormField, Input, Select, Textarea } from "@/components/ui/form-field";
import { EmptyState, PageSkeleton } from "@/components/ui/states";
import { FaceCaptureModal } from "@/components/hr/face-capture-modal";
import { useWorkspace } from "@/components/providers/workspace-provider";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import {
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  type EmployeeStatus,
  type EmploymentType,
} from "@/types";

interface EmployeeDetailData {
  isHrAdmin: boolean;
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    profilePictureUrl: string | null;
    phone: string;
    email: string;
    address: string;
    branchId: string;
    branchName: string;
    departmentName: string;
    designation: string;
    employmentType: EmploymentType;
    status: EmployeeStatus;
    joiningDate: string;
    notes: string;
    fatherName?: string;
    motherName?: string;
    nationalId?: string;
    gender?: string;
    maritalStatus?: string;
    dateOfBirth?: string | null;
    religion?: string;
    nationality?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    emergencyContactRelation?: string;
    basicSalaryMinor?: number;
    linkedUser: {
      id: string;
      username: string;
      email: string;
      status: string;
    } | null;
    biometricEnrollment: {
      enrolled: boolean;
      enrolledAt?: string;
      enrolledByName?: string;
    };
  };
  attendanceHistory: Array<{
    id: string;
    attendanceDate: string;
    checkInAt: string | null;
    checkOutAt: string | null;
    totalWorkingMinutes: number;
    status: string;
    method: string;
  }>;
  overtimeRequests: Array<{
    id: string;
    requestNumber: string;
    date: string;
    requestedHours: number;
    approvedHours: number;
    reason: string;
    status: string;
  }>;
  salaryPayments: Array<{
    id: string;
    receiptNumber: string;
    salaryPeriod: string;
    amountMinor: number;
    paymentMethod: string;
    paidAt: string;
  }>;
}

export default function EmployeeProfilePage() {
  const params = useParams();
  const id = String(params.id || "");
  const { organization } = useWorkspace();

  const [data, setData] = useState<EmployeeDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"attendance" | "overtime" | "salary">("attendance");
  const [faceOpen, setFaceOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    designation: "",
    basicSalary: "0",
    status: "ACTIVE" as EmployeeStatus,
    notes: "",
  });

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/workspace/hr/employees/${id}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load profile");
      setData(json);
      setEditForm({
        fullName: json.employee.fullName,
        phone: json.employee.phone,
        email: json.employee.email || "",
        designation: json.employee.designation,
        basicSalary: String((json.employee.basicSalaryMinor ?? 0) / 100),
        status: json.employee.status,
        notes: json.employee.notes || "",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load employee");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/workspace/hr/employees/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: editForm.fullName,
          phone: editForm.phone,
          email: editForm.email,
          designation: editForm.designation,
          basicSalary: Number(editForm.basicSalary) || 0,
          status: editForm.status,
          notes: editForm.notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      toast.success("Employee profile updated.");
      setEditOpen(false);
      loadDetail();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleRemoveBiometrics() {
    const res = await fetch(`/api/workspace/hr/employees/${id}/biometrics`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success("Biometric enrollment removed.");
      loadDetail();
    } else {
      toast.error("Could not remove biometric enrollment.");
    }
  }

  if (loading || !data) return <PageSkeleton />;
  const { employee, isHrAdmin } = data;

  return (
    <div className="space-y-6">
      <Link
        href="/workspace/hr/employees"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Employees
      </Link>

      <PageHeader
        title={employee.fullName}
        description={`${employee.employeeCode} • ${employee.designation} • ${employee.branchName}`}
        actions={
          isHrAdmin ? (
            <div className="flex flex-wrap items-center gap-2">
              {!employee.linkedUser && (
                <Link href={`/workspace/team?employeeId=${employee.id}`}>
                  <Button variant="outline" size="sm">
                    <UserPlus className="h-3.5 w-3.5" />
                    Create Team Login
                  </Button>
                </Link>
              )}
              <Button variant="outline" size="sm" onClick={() => setFaceOpen(true)}>
                <Camera className="h-3.5 w-3.5" />
                {employee.biometricEnrollment.enrolled
                  ? "Re-enroll Face ID"
                  : "Enroll Face ID"}
              </Button>
              <Button size="sm" onClick={() => setEditOpen(true)}>
                <Edit3 className="h-3.5 w-3.5" />
                Edit Profile
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Profile Summary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="p-4 space-y-2 text-xs">
          <p className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
            Employment & Access
          </p>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Department</span>
            <span className="font-semibold">{employee.departmentName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Type</span>
            <span className="font-semibold">
              {EMPLOYMENT_TYPE_LABELS[employee.employmentType]}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Joined</span>
            <span className="font-semibold">{formatDate(employee.joiningDate)}</span>
          </div>
          {isHrAdmin && (
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Basic Salary</span>
              <span className="font-bold text-[var(--brand-text)]">
                {formatMoney(employee.basicSalaryMinor ?? 0, organization.currency)}
              </span>
            </div>
          )}
          <div className="flex justify-between items-center pt-1 border-t border-[var(--border-subtle)]">
            <span className="text-[var(--text-muted)]">Workspace Login</span>
            {employee.linkedUser ? (
              <Badge variant="success">@{employee.linkedUser.username}</Badge>
            ) : (
              <Badge variant="neutral">Not Linked</Badge>
            )}
          </div>
        </Card>

        <Card className="p-4 space-y-2 text-xs">
          <p className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
            Contact & Personal
          </p>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Phone</span>
            <span className="font-semibold">{employee.phone}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Email</span>
            <span className="font-semibold">{employee.email || "—"}</span>
          </div>
          {isHrAdmin && (
            <>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">CNIC / National ID</span>
                <span className="font-mono font-semibold">
                  {employee.nationalId || "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Emergency Contact</span>
                <span className="font-semibold">
                  {employee.emergencyContactName
                    ? `${employee.emergencyContactName} (${employee.emergencyContactPhone})`
                    : "—"}
                </span>
              </div>
            </>
          )}
        </Card>

        <Card className="p-4 space-y-2 text-xs">
          <p className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
            Biometric Attendance Status
          </p>
          {employee.biometricEnrollment.enrolled ? (
            <div className="space-y-2">
              <Badge variant="success">
                <ShieldCheck className="h-3 w-3" />
                Encrypted Template Enrolled
              </Badge>
              <p className="text-[var(--text-muted)]">
                Enrolled on{" "}
                {employee.biometricEnrollment.enrolledAt
                  ? formatDate(employee.biometricEnrollment.enrolledAt, true)
                  : "—"}
                . Template is AES-256-GCM encrypted and never exposed via APIs.
              </p>
              {isHrAdmin && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleRemoveBiometrics}
                  className="text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove Biometric Data
                </Button>
              )}
            </div>
          ) : (
            <p className="text-[var(--text-muted)]">
              Not enrolled. Manual attendance is active; you may optionally enroll a
              face template with employee consent.
            </p>
          )}
        </Card>
      </div>

      {/* History Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-2">
        {(
          [
            { id: "attendance", label: `Attendance (${data.attendanceHistory.length})`, icon: Clock },
            { id: "overtime", label: `Overtime (${data.overtimeRequests.length})`, icon: Clock },
            ...(isHrAdmin
              ? [
                  {
                    id: "salary" as const,
                    label: `Salary Payments (${data.salaryPayments.length})`,
                    icon: Wallet,
                  },
                ]
              : []),
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                tab === t.id
                  ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                  : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        {tab === "attendance" &&
          (data.attendanceHistory.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="No attendance records yet"
              description="Check-ins and check-outs will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Check-In</th>
                    <th className="px-4 py-3">Check-Out</th>
                    <th className="px-4 py-3">Hours</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.attendanceHistory.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-mono text-xs font-semibold">
                        {a.attendanceDate}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {a.checkInAt ? new Date(a.checkInAt).toLocaleTimeString() : "—"}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {a.checkOutAt ? new Date(a.checkOutAt).toLocaleTimeString() : "—"}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        {(a.totalWorkingMinutes / 60).toFixed(1)}h
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {a.method === "CAMERA_VERIFIED" ? "Camera Kiosk" : "Manual"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            a.status === "PRESENT"
                              ? "success"
                              : a.status === "LATE"
                                ? "warning"
                                : "info"
                          }
                        >
                          {a.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === "overtime" &&
          (data.overtimeRequests.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="No overtime requests"
              description="Submitted overtime hours appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Ref #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Requested</th>
                    <th className="px-4 py-3">Approved</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.overtimeRequests.map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 font-mono text-xs">{o.requestNumber}</td>
                      <td className="px-4 py-3 text-xs">{o.date}</td>
                      <td className="px-4 py-3 text-xs">{o.requestedHours}h</td>
                      <td className="px-4 py-3 text-xs font-bold">{o.approvedHours}h</td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            o.status === "APPROVED"
                              ? "success"
                              : o.status === "REJECTED"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {o.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {tab === "salary" &&
          (data.salaryPayments.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-5 w-5" />}
              title="No salary payments yet"
              description="Disbursed salary slips will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                    <th className="px-4 py-3">Receipt #</th>
                    <th className="px-4 py-3">Period</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.salaryPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-3 font-mono text-xs font-bold">
                        {p.receiptNumber}
                      </td>
                      <td className="px-4 py-3 text-xs">{p.salaryPeriod}</td>
                      <td className="px-4 py-3 text-xs">{p.paymentMethod}</td>
                      <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                        {formatDate(p.paidAt, true)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-emerald-600">
                        {formatMoney(p.amountMinor, organization.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
      </Card>

      {/* Edit Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Employee Profile"
        size="md"
      >
        <form onSubmit={handleSaveEdit} className="space-y-3.5">
          <FormField label="Full Name" required>
            <Input
              required
              value={editForm.fullName}
              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Phone" required>
              <Input
                required
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              />
            </FormField>
            <FormField label="Email">
              <Input
                type="email"
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Designation" required>
              <Input
                required
                value={editForm.designation}
                onChange={(e) =>
                  setEditForm({ ...editForm, designation: e.target.value })
                }
              />
            </FormField>
            <FormField label={`Basic Salary (${organization.currency})`}>
              <Input
                type="number"
                min={0}
                value={editForm.basicSalary}
                onChange={(e) =>
                  setEditForm({ ...editForm, basicSalary: e.target.value })
                }
              />
            </FormField>
          </div>
          <FormField label="Status">
            <Select
              value={editForm.status}
              onChange={(e) =>
                setEditForm({ ...editForm, status: e.target.value as EmployeeStatus })
              }
            >
              {Object.entries(EMPLOYEE_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Notes">
            <Textarea
              rows={2}
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
            />
          </FormField>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      <FaceCaptureModal
        open={faceOpen}
        onClose={() => setFaceOpen(false)}
        mode="ENROLL"
        employeeName={employee.fullName}
        onEnrollCaptured={async (vector) => {
          const res = await fetch(
            `/api/workspace/hr/employees/${employee.id}/biometrics`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ consentGiven: true, vector }),
            }
          );
          const json = await res.json();
          if (!res.ok) throw new Error(json.error || "Enrollment failed");
          toast.success("Encrypted face template saved.");
          loadDetail();
        }}
      />
    </div>
  );
}
