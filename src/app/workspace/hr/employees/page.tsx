"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Download,
  Eye,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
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
import { downloadExcelCsv, openPrintableHtmlDocument } from "@/lib/export";
import {
  EMPLOYEE_STATUS_LABELS,
  EMPLOYMENT_TYPE_LABELS,
  type EmployeeStatus,
  type EmploymentType,
} from "@/types";

interface EmployeeRow {
  id: string;
  employeeCode: string;
  fullName: string;
  profilePictureUrl: string | null;
  phone: string;
  email: string;
  branchId: string;
  branchName: string;
  departmentId: string | null;
  departmentName: string;
  designation: string;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  joiningDate: string;
  linkedUserId: string | null;
  hasBiometricEnrollment: boolean;
  basicSalaryMinor?: number;
}

const WIZARD_STEPS = [
  "Personal Information",
  "Contact Information",
  "Employment Information",
  "Photo & Face Enrollment",
  "Review & Save",
];

export default function EmployeesPage() {
  const { organization, selectedBranchId } = useWorkspace();

  const [isHrAdmin, setIsHrAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    totalEmployees: 0,
    activeEmployees: 0,
    presentToday: 0,
    absentToday: 0,
    onLeave: 0,
    pendingAttendanceRequests: 0,
  });
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [branches, setBranches] = useState<Array<{ id: string; name: string; code: string }>>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; name: string }>>([]);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");

  // 5-Step Employee Creation Wizard
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [faceModalOpen, setFaceModalOpen] = useState(false);
  const [pendingFaceVector, setPendingFaceVector] = useState<number[] | null>(null);

  const [form, setForm] = useState({
    employeeCode: "",
    fullName: "",
    fatherName: "",
    motherName: "",
    nationalId: "",
    gender: "",
    maritalStatus: "",
    dateOfBirth: "",
    religion: "",
    nationality: "Pakistani",
    phone: "",
    email: "",
    address: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    emergencyContactRelation: "",
    joiningDate: new Date().toISOString().slice(0, 10),
    departmentId: "",
    designation: "",
    branchId: "",
    employmentType: "FULL_TIME" as EmploymentType,
    status: "ACTIVE" as EmployeeStatus,
    basicSalary: "0",
    notes: "",
    profilePictureUrl: "" as string | null,
  });

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedBranchId && selectedBranchId !== "ALL") {
        qs.set("branchId", selectedBranchId);
      }
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter !== "ALL") qs.set("status", statusFilter);
      if (deptFilter !== "ALL") qs.set("departmentId", deptFilter);

      const res = await fetch(`/api/workspace/hr/employees?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load employees");
      setIsHrAdmin(Boolean(json.isHrAdmin));
      setSummary(json.summary);
      setEmployees(json.employees || []);
      setBranches(json.branches || []);
      setDepartments(json.departments || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not load employees");
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, search, statusFilter, deptFilter]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  function openWizard() {
    setStep(0);
    setPendingFaceVector(null);
    setForm({
      employeeCode: `EMP-${String(Math.floor(100 + Math.random() * 900))}`,
      fullName: "",
      fatherName: "",
      motherName: "",
      nationalId: "",
      gender: "",
      maritalStatus: "",
      dateOfBirth: "",
      religion: "",
      nationality: "Pakistani",
      phone: "",
      email: "",
      address: "",
      emergencyContactName: "",
      emergencyContactPhone: "",
      emergencyContactRelation: "",
      joiningDate: new Date().toISOString().slice(0, 10),
      departmentId: departments[0]?.id || "",
      designation: "",
      branchId:
        selectedBranchId !== "ALL"
          ? selectedBranchId
          : branches[0]?.id || "",
      employmentType: "FULL_TIME",
      status: "ACTIVE",
      basicSalary: "35000",
      notes: "",
      profilePictureUrl: null,
    });
    setWizardOpen(true);
  }

  function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      toast.error("Please select an image smaller than 1.5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        profilePictureUrl: typeof reader.result === "string" ? reader.result : null,
      }));
    };
    reader.readAsDataURL(file);
  }

  async function saveEmployee() {
    setSaving(true);
    try {
      const res = await fetch("/api/workspace/hr/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          departmentId: form.departmentId || null,
          dateOfBirth: form.dateOfBirth || null,
          basicSalary: Number(form.basicSalary) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not create employee");

      // If face template was captured in Step 4, enroll encrypted template right away
      if (pendingFaceVector && json.employee?.id) {
        const bioRes = await fetch(
          `/api/workspace/hr/employees/${json.employee.id}/biometrics`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              consentGiven: true,
              vector: pendingFaceVector,
            }),
          }
        );
        if (!bioRes.ok) {
          toast.warning("Employee saved, but face enrollment could not be stored.");
        }
      }

      toast.success(
        `Employee ${json.employee.fullName} (${json.employee.employeeCode}) created.`
      );
      setWizardOpen(false);
      loadEmployees();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save employee");
    } finally {
      setSaving(false);
    }
  }

  function exportCsv() {
    downloadExcelCsv(
      `ozorko-employees-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Employee ID",
        "Full Name",
        "Designation",
        "Department",
        "Branch",
        "Type",
        "Phone",
        "Status",
        "Joined",
      ],
      employees.map((e) => [
        e.employeeCode,
        e.fullName,
        e.designation,
        e.departmentName,
        e.branchName,
        EMPLOYMENT_TYPE_LABELS[e.employmentType],
        e.phone,
        EMPLOYEE_STATUS_LABELS[e.status],
        formatDate(e.joiningDate),
      ])
    );
  }

  if (loading && employees.length === 0) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employees & HR Directory"
        description="Manage employee records, branch and department assignments, optional face enrollment, and team logins."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="h-3.5 w-3.5" />
              Excel CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                openPrintableHtmlDocument(
                  `${organization.name} — Employee Directory`,
                  `<h1>${organization.name} — Employee Directory</h1>
                  <div class="meta">Generated ${formatDate(new Date(), true)} • Active: ${summary.activeEmployees}</div>
                  <table><thead><tr><th>ID</th><th>Name</th><th>Designation</th><th>Department</th><th>Branch</th><th>Phone</th><th>Status</th></tr></thead>
                  <tbody>${employees
                    .map(
                      (e) =>
                        `<tr><td>${e.employeeCode}</td><td><strong>${e.fullName}</strong></td><td>${e.designation}</td><td>${e.departmentName}</td><td>${e.branchName}</td><td>${e.phone}</td><td>${EMPLOYEE_STATUS_LABELS[e.status]}</td></tr>`
                    )
                    .join("")}</tbody></table>`
                )
              }
            >
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </Button>
            {isHrAdmin && (
              <Button size="sm" onClick={openWizard}>
                <Plus className="h-4 w-4" />
                Add Employee
              </Button>
            )}
          </div>
        }
      />

      {/* HR Dashboard KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Total Staff</span>
            <Users className="h-4 w-4 text-[var(--brand-text)]" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold">{summary.totalEmployees}</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Active</span>
            <UserCheck className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-600">
            {summary.activeEmployees}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Present Today</p>
          <p className="mt-1.5 text-2xl font-extrabold text-[var(--brand-text)]">
            {summary.presentToday}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Absent Today</p>
          <p className="mt-1.5 text-2xl font-extrabold text-amber-600">
            {summary.absentToday}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">On Leave</p>
          <p className="mt-1.5 text-2xl font-extrabold text-blue-600">
            {summary.onLeave}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-[var(--text-muted)]">Pending Requests</p>
          <p className="mt-1.5 text-2xl font-extrabold">
            {summary.pendingAttendanceRequests}
          </p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search by employee name, ID, designation, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          aria-label="Filter by department"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="w-full md:w-44"
        >
          <option value="ALL">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full md:w-40"
        >
          <option value="ALL">All Statuses</option>
          {Object.entries(EMPLOYEE_STATUS_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </Card>

      {/* Employees Table */}
      <Card className="overflow-hidden">
        {employees.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No employees found"
            description="Add your team members here to track attendance, requests, and payroll."
            action={
              isHrAdmin ? (
                <Button size="sm" onClick={openWizard}>
                  <Plus className="h-4 w-4" />
                  Add Employee
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-left text-xs uppercase text-[var(--text-muted)]">
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Role / Department</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Access & Face ID</th>
                  {isHrAdmin && (
                    <th className="px-4 py-3 text-right">Basic Salary</th>
                  )}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {employees.map((e) => (
                  <tr key={e.id} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {e.profilePictureUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={e.profilePictureUrl}
                            alt={e.fullName}
                            className="h-9 w-9 rounded-full object-cover border border-[var(--border-default)]"
                          />
                        ) : (
                          <div className="h-9 w-9 rounded-full bg-[var(--brand-soft)] text-[var(--brand-text)] font-bold text-xs flex items-center justify-center">
                            {e.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <Link
                            href={`/workspace/hr/employees/${e.id}`}
                            className="font-bold text-[var(--text-primary)] hover:text-[var(--brand-text)]"
                          >
                            {e.fullName}
                          </Link>
                          <p className="text-xs font-mono text-[var(--text-muted)]">
                            {e.employeeCode} • {e.phone}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-[var(--text-primary)]">
                        {e.designation}
                      </p>
                      <p className="text-[var(--text-muted)]">
                        {e.departmentName} • {EMPLOYMENT_TYPE_LABELS[e.employmentType]}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs">{e.branchName}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={e.linkedUserId ? "success" : "neutral"}>
                          {e.linkedUserId ? "Login Linked" : "No Login"}
                        </Badge>
                        {e.hasBiometricEnrollment && (
                          <Badge variant="brand">
                            <ShieldCheck className="h-3 w-3" />
                            Face ID
                          </Badge>
                        )}
                      </div>
                    </td>
                    {isHrAdmin && (
                      <td className="px-4 py-3 text-right font-semibold">
                        {formatMoney(
                          e.basicSalaryMinor ?? 0,
                          organization.currency
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          e.status === "ACTIVE"
                            ? "success"
                            : e.status === "ON_LEAVE"
                              ? "info"
                              : "neutral"
                        }
                      >
                        {EMPLOYEE_STATUS_LABELS[e.status]}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link href={`/workspace/hr/employees/${e.id}`}>
                          <Button variant="ghost" size="sm">
                            <Eye className="h-3.5 w-3.5" />
                            Profile
                          </Button>
                        </Link>
                        {isHrAdmin && !e.linkedUserId && (
                          <Link href={`/workspace/team?employeeId=${e.id}`}>
                            <Button variant="outline" size="sm">
                              <UserPlus className="h-3.5 w-3.5" />
                              Create Login
                            </Button>
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* 5-Step Employee Creation Wizard */}
      <Modal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        title={`Add Employee — Step ${step + 1} of 5: ${WIZARD_STEPS[step]}`}
        description="Employee records remain separate from authentication accounts until you create a login in Team Management."
        size="lg"
      >
        <div className="space-y-5">
          {/* Step Indicator */}
          <div className="grid grid-cols-5 gap-1.5">
            {WIZARD_STEPS.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => idx <= step && setStep(idx)}
                className={`rounded-lg px-2 py-1.5 text-[11px] font-semibold text-center truncate transition-colors ${
                  idx === step
                    ? "bg-[var(--brand-primary)] text-[var(--brand-primary-fg)]"
                    : idx < step
                      ? "bg-[var(--brand-soft)] text-[var(--brand-text)] cursor-pointer"
                      : "bg-[var(--bg-subtle)] text-[var(--text-muted)]"
                }`}
              >
                {idx + 1}. {label.split(" ")[0]}
              </button>
            ))}
          </div>

          {step === 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormField label="Employee ID" required>
                <Input
                  value={form.employeeCode}
                  onChange={(e) =>
                    setForm({ ...form, employeeCode: e.target.value })
                  }
                />
              </FormField>
              <FormField label="Full Name" required>
                <Input
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                />
              </FormField>
              <FormField label="Father Name (Optional)">
                <Input
                  value={form.fatherName}
                  onChange={(e) =>
                    setForm({ ...form, fatherName: e.target.value })
                  }
                />
              </FormField>
              <FormField label="Mother Name (Optional)">
                <Input
                  value={form.motherName}
                  onChange={(e) =>
                    setForm({ ...form, motherName: e.target.value })
                  }
                />
              </FormField>
              <FormField label="CNIC / National ID (Optional, HR-restricted)">
                <Input
                  placeholder="e.g. 42101-1234567-1"
                  value={form.nationalId}
                  onChange={(e) =>
                    setForm({ ...form, nationalId: e.target.value })
                  }
                />
              </FormField>
              <FormField label="Date of Birth (Optional)">
                <Input
                  type="date"
                  value={form.dateOfBirth}
                  onChange={(e) =>
                    setForm({ ...form, dateOfBirth: e.target.value })
                  }
                />
              </FormField>
              <FormField label="Gender (Optional)">
                <Select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                >
                  <option value="">Prefer not to specify</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </Select>
              </FormField>
              <FormField label="Marital Status (Optional)">
                <Select
                  value={form.maritalStatus}
                  onChange={(e) =>
                    setForm({ ...form, maritalStatus: e.target.value })
                  }
                >
                  <option value="">Not specified</option>
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                </Select>
              </FormField>
              <FormField label="Religion (Optional)">
                <Input
                  value={form.religion}
                  onChange={(e) => setForm({ ...form, religion: e.target.value })}
                />
              </FormField>
              <FormField label="Nationality (Optional)">
                <Input
                  value={form.nationality}
                  onChange={(e) =>
                    setForm({ ...form, nationality: e.target.value })
                  }
                />
              </FormField>
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormField label="Phone Number" required>
                <Input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </FormField>
              <FormField label="Email (Optional)">
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="Residential Address (Optional)">
                  <Input
                    value={form.address}
                    onChange={(e) =>
                      setForm({ ...form, address: e.target.value })
                    }
                  />
                </FormField>
              </div>
              <FormField label="Emergency Contact Name">
                <Input
                  value={form.emergencyContactName}
                  onChange={(e) =>
                    setForm({ ...form, emergencyContactName: e.target.value })
                  }
                />
              </FormField>
              <FormField label="Emergency Contact Phone">
                <Input
                  value={form.emergencyContactPhone}
                  onChange={(e) =>
                    setForm({ ...form, emergencyContactPhone: e.target.value })
                  }
                />
              </FormField>
              <FormField label="Relationship">
                <Input
                  placeholder="e.g. Father, Spouse, Sibling"
                  value={form.emergencyContactRelation}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      emergencyContactRelation: e.target.value,
                    })
                  }
                />
              </FormField>
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <FormField label="Branch" required>
                <Select
                  value={form.branchId}
                  onChange={(e) =>
                    setForm({ ...form, branchId: e.target.value })
                  }
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Department">
                <Select
                  value={form.departmentId}
                  onChange={(e) =>
                    setForm({ ...form, departmentId: e.target.value })
                  }
                >
                  <option value="">Unassigned</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Designation" required>
                <Input
                  placeholder="e.g. Cashier, Head Chef, Store Supervisor"
                  value={form.designation}
                  onChange={(e) =>
                    setForm({ ...form, designation: e.target.value })
                  }
                />
              </FormField>
              <FormField label="Joining Date">
                <Input
                  type="date"
                  value={form.joiningDate}
                  onChange={(e) =>
                    setForm({ ...form, joiningDate: e.target.value })
                  }
                />
              </FormField>
              <FormField label="Employment Type">
                <Select
                  value={form.employmentType}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      employmentType: e.target.value as EmploymentType,
                    })
                  }
                >
                  {Object.entries(EMPLOYMENT_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label={`Basic Monthly Salary (${organization.currency})`}>
                <Input
                  type="number"
                  min={0}
                  value={form.basicSalary}
                  onChange={(e) =>
                    setForm({ ...form, basicSalary: e.target.value })
                  }
                />
              </FormField>
              <div className="sm:col-span-2">
                <FormField label="HR Notes (Optional)">
                  <Textarea
                    rows={2}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </FormField>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--border-default)] p-4 flex flex-col sm:flex-row items-center gap-4">
                {form.profilePictureUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={form.profilePictureUrl}
                    alt="Profile preview"
                    className="h-20 w-20 rounded-full object-cover border border-[var(--border-default)]"
                  />
                ) : (
                  <div className="h-20 w-20 rounded-full bg-[var(--bg-subtle)] flex items-center justify-center text-xs text-[var(--text-muted)]">
                    No Photo
                  </div>
                )}
                <div className="flex-1 space-y-1.5">
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    Profile Picture (Optional)
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Upload a standard profile photo (PNG/JPG up to 1.5 MB).
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)]/40 p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      Optional Face Verification Enrollment
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      Enroll a local encrypted biometric template so this employee can
                      check in at the attendance kiosk. Always optional — manual
                      attendance remains available.
                    </p>
                  </div>
                  {pendingFaceVector && (
                    <Badge variant="success">
                      <CheckCircle2 className="h-3 w-3" />
                      Captured
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setFaceModalOpen(true)}
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {pendingFaceVector
                      ? "Re-capture Face Sample"
                      : "Enroll Face Verification"}
                  </Button>
                  {pendingFaceVector && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setPendingFaceVector(null)}
                    >
                      Clear Sample
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-canvas)] p-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[var(--text-muted)]">Employee ID</span>
                <p className="font-mono font-bold">{form.employeeCode}</p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Full Name</span>
                <p className="font-bold">{form.fullName}</p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Phone</span>
                <p className="font-semibold">{form.phone}</p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Designation</span>
                <p className="font-semibold">{form.designation}</p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Basic Salary</span>
                <p className="font-bold">
                  {formatMoney(
                    Math.round((Number(form.basicSalary) || 0) * 100),
                    organization.currency
                  )}
                </p>
              </div>
              <div>
                <span className="text-[var(--text-muted)]">Face Verification</span>
                <p className="font-semibold">
                  {pendingFaceVector ? "Template ready (encrypted on save)" : "Not enrolled (optional)"}
                </p>
              </div>
            </div>
          )}

          {/* Wizard Navigation */}
          <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
            <Button
              type="button"
              variant="outline"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              Back
            </Button>

            {step < 4 ? (
              <Button
                type="button"
                onClick={() => {
                  if (step === 0 && (!form.employeeCode.trim() || !form.fullName.trim())) {
                    toast.error("Employee ID and Full Name are required.");
                    return;
                  }
                  if (step === 1 && !form.phone.trim()) {
                    toast.error("Phone number is required.");
                    return;
                  }
                  if (step === 2 && (!form.designation.trim() || !form.branchId)) {
                    toast.error("Branch and Designation are required.");
                    return;
                  }
                  setStep((s) => s + 1);
                }}
              >
                Continue
              </Button>
            ) : (
              <Button type="button" loading={saving} onClick={saveEmployee}>
                Save Employee Record
              </Button>
            )}
          </div>
        </div>
      </Modal>

      <FaceCaptureModal
        open={faceModalOpen}
        onClose={() => setFaceModalOpen(false)}
        mode="ENROLL"
        employeeName={form.fullName || form.employeeCode}
        onEnrollCaptured={(vector) => {
          setPendingFaceVector(vector);
          toast.success("Face sample captured locally. Complete Step 5 to save.");
        }}
      />
    </div>
  );
}
