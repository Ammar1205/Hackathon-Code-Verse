import { Types } from "mongoose";
import {
  Attendance,
  AttendanceRequest,
  BiometricEnrollment,
  Employee,
  EmployeeLeave,
  Organization,
  OvertimeRequest,
  SalaryPayment,
  SalaryRecord,
} from "@/models";
import { HttpError, type TenantContext } from "@/lib/tenant";
import {
  cosineSimilarity,
  decryptBiometricVector,
} from "@/lib/biometric-crypto";
import { toMinor } from "@/lib/money";
import { runWithOptionalTransaction, sessionOpts } from "@/lib/transactions";
import { generateNextSequenceCode } from "@/services/inventory.service";
import { emitFinancialEvent } from "@/services/financial-event.service";
import { writeAuditLog } from "@/services/audit.service";
import type { AttendanceMethod, AttendanceStatus, ExpensePaymentMethod } from "@/types";

export function formatOrgDateYYYYMMDD(date: Date, timezone = "Asia/Karachi"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function getOrgTimeMinutes(date: Date, timezone = "Asia/Karachi"): number {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
    const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return h * 60 + m;
  } catch {
    return date.getHours() * 60 + date.getMinutes();
  }
}

function parseHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
}

/**
 * Records CHECK_IN, CHECK_OUT (supporting overnight shifts), or MARK_STATUS.
 */
export async function recordAttendanceAction(
  ctx: TenantContext,
  input: {
    employeeId: string;
    branchId: string;
    action: "CHECK_IN" | "CHECK_OUT" | "MARK_STATUS";
    date?: string;
    status?: AttendanceStatus;
    method?: AttendanceMethod;
    notes?: string;
  }
) {
  if (!Types.ObjectId.isValid(input.employeeId)) {
    throw new HttpError(400, "Invalid employee ID.", "INVALID_EMPLOYEE");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const [employee, orgDoc] = await Promise.all([
    Employee.findOne({
      _id: new Types.ObjectId(input.employeeId),
      organizationId: orgObjId,
    }).lean(),
    Organization.findById(orgObjId)
      .select("timezone attendanceConfig")
      .lean(),
  ]);

  if (!employee) {
    throw new HttpError(404, "Employee not found.", "NOT_FOUND");
  }

  const tz = orgDoc?.timezone || ctx.organization.timezone || "Asia/Karachi";
  const cfg = orgDoc?.attendanceConfig ?? {
    workStartTime: "09:00",
    workEndTime: "18:00",
    lateThresholdMinutes: 15,
  };
  const now = new Date();
  const targetDate = input.date || formatOrgDateYYYYMMDD(now, tz);

  if (input.action === "CHECK_IN") {
    const existing = await Attendance.findOne({
      organizationId: orgObjId,
      employeeId: employee._id,
      attendanceDate: targetDate,
    });

    if (existing && existing.checkInAt && !existing.checkOutAt) {
      throw new HttpError(
        409,
        `${employee.fullName} is already checked in for ${targetDate}.`,
        "ALREADY_CHECKED_IN"
      );
    }
    if (existing && existing.checkInAt && existing.checkOutAt) {
      throw new HttpError(
        409,
        `Attendance for ${employee.fullName} on ${targetDate} is already completed.`,
        "ATTENDANCE_ALREADY_COMPLETED"
      );
    }

    const currentMins = getOrgTimeMinutes(now, tz);
    const startMins = parseHHMM(cfg.workStartTime || "09:00");
    const isLate = currentMins > startMins + (cfg.lateThresholdMinutes ?? 15);
    const computedStatus: AttendanceStatus = isLate ? "LATE" : "PRESENT";

    const doc = await Attendance.findOneAndUpdate(
      {
        organizationId: orgObjId,
        employeeId: employee._id,
        attendanceDate: targetDate,
      },
      {
        $set: {
          branchId: new Types.ObjectId(input.branchId),
          employeeName: employee.fullName,
          employeeCode: employee.employeeCode,
          checkInAt: now,
          status: computedStatus,
          method: input.method || "MANUAL",
          recordedBy: new Types.ObjectId(ctx.user.id),
          recordedByName: ctx.user.name,
          notes: input.notes || "",
        },
      },
      { upsert: true, new: true }
    );

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: input.branchId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "ATTENDANCE_CHECK_IN",
      entityType: "Attendance",
      entityId: doc._id.toString(),
      summary: `${employee.fullName} checked in (${computedStatus}, ${input.method || "MANUAL"}).`,
    });

    return { record: doc, actionTaken: "CHECK_IN" as const };
  }

  if (input.action === "CHECK_OUT") {
    // Support overnight shifts: check today first, then check yesterday's open check-in
    let openRecord = await Attendance.findOne({
      organizationId: orgObjId,
      employeeId: employee._id,
      attendanceDate: targetDate,
      checkInAt: { $ne: null },
      checkOutAt: null,
    });

    if (!openRecord) {
      const yesterday = new Date(now.getTime() - 86400000);
      const yDate = formatOrgDateYYYYMMDD(yesterday, tz);
      openRecord = await Attendance.findOne({
        organizationId: orgObjId,
        employeeId: employee._id,
        attendanceDate: yDate,
        checkInAt: { $ne: null },
        checkOutAt: null,
      });
    }

    if (!openRecord || !openRecord.checkInAt) {
      throw new HttpError(
        409,
        `No active check-in found for ${employee.fullName}. Check in first.`,
        "NOT_CHECKED_IN"
      );
    }

    const workedMinutes = Math.max(
      1,
      Math.round((now.getTime() - openRecord.checkInAt.getTime()) / 60000)
    );
    openRecord.checkOutAt = now;
    openRecord.totalWorkingMinutes = workedMinutes;
    if (input.notes) {
      openRecord.notes = [openRecord.notes, input.notes].filter(Boolean).join(" | ");
    }
    await openRecord.save();

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: openRecord.branchId.toString(),
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "ATTENDANCE_CHECK_OUT",
      entityType: "Attendance",
      entityId: openRecord._id.toString(),
      summary: `${employee.fullName} checked out (${(workedMinutes / 60).toFixed(1)} hrs worked).`,
    });

    return { record: openRecord, actionTaken: "CHECK_OUT" as const };
  }

  // MARK_STATUS (manual admin override: PRESENT, ABSENT, LATE, ON_LEAVE, HALF_DAY)
  const targetStatus = input.status || "PRESENT";
  if (targetStatus === "ABSENT" && targetDate === formatOrgDateYYYYMMDD(now, tz)) {
    const currentMins = getOrgTimeMinutes(now, tz);
    const startMins = parseHHMM(cfg.workStartTime || "09:00");
    if (currentMins < startMins + (cfg.lateThresholdMinutes ?? 15)) {
      throw new HttpError(
        400,
        `Cannot mark ${employee.fullName} absent before the scheduled attendance window (${cfg.workStartTime} + ${cfg.lateThresholdMinutes}m) has passed.`,
        "BEFORE_ATTENDANCE_WINDOW"
      );
    }
  }

  const marked = await Attendance.findOneAndUpdate(
    {
      organizationId: orgObjId,
      employeeId: employee._id,
      attendanceDate: targetDate,
    },
    {
      $set: {
        branchId: new Types.ObjectId(input.branchId),
        employeeName: employee.fullName,
        employeeCode: employee.employeeCode,
        status: targetStatus,
        method: "MANUAL",
        recordedBy: new Types.ObjectId(ctx.user.id),
        recordedByName: ctx.user.name,
        notes: input.notes || `Marked ${targetStatus} manually`,
      },
    },
    { upsert: true, new: true }
  );

  return { record: marked, actionTaken: "MARK_STATUS" as const };
}

/**
 * Claimed-identity 1:1 local face verification against AES-256-GCM encrypted template.
 * Never fakes a match; rejects honestly below threshold so manual verification can be used.
 */
export async function verifyKioskFaceAndRecordAttendance(
  ctx: TenantContext,
  input: {
    employeeCode: string;
    branchId: string;
    vector: number[];
  }
) {
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const employee = await Employee.findOne({
    organizationId: orgObjId,
    employeeCode: input.employeeCode.trim().toUpperCase(),
    status: "ACTIVE",
  }).lean();

  if (!employee) {
    throw new HttpError(
      404,
      `Active employee with ID "${input.employeeCode}" was not found.`,
      "EMPLOYEE_NOT_FOUND"
    );
  }

  const enrollment = await BiometricEnrollment.findOne({
    organizationId: orgObjId,
    employeeId: employee._id,
  })
    .select("+encryptedTemplate +iv +authTag")
    .lean();

  if (!enrollment) {
    throw new HttpError(
      400,
      `${employee.fullName} does not have face verification enrolled. Use manual attendance or enroll in Employee Settings.`,
      "NOT_ENROLLED"
    );
  }

  const storedVector = decryptBiometricVector({
    ciphertext: enrollment.encryptedTemplate,
    iv: enrollment.iv,
    authTag: enrollment.authTag,
  });

  const similarity = cosineSimilarity(input.vector, storedVector);
  const MATCH_THRESHOLD = 0.84;

  if (similarity < MATCH_THRESHOLD) {
    return {
      matched: false,
      employeeName: employee.fullName,
      employeeCode: employee.employeeCode,
      message:
        "Face verification did not reach the required confidence threshold. Retry in better lighting or use authorized manual attendance.",
    };
  }

  // Decide check-in vs check-out automatically based on open attendance record
  const tz = ctx.organization.timezone || "Asia/Karachi";
  const now = new Date();
  const today = formatOrgDateYYYYMMDD(now, tz);
  const yesterday = formatOrgDateYYYYMMDD(
    new Date(now.getTime() - 86400000),
    tz
  );

  const openPunch = await Attendance.findOne({
    organizationId: orgObjId,
    employeeId: employee._id,
    attendanceDate: { $in: [today, yesterday] },
    checkInAt: { $ne: null },
    checkOutAt: null,
  }).lean();

  const action = openPunch ? "CHECK_OUT" : "CHECK_IN";
  const result = await recordAttendanceAction(ctx, {
    employeeId: employee._id.toString(),
    branchId: input.branchId,
    action,
    method: "CAMERA_VERIFIED",
    notes: "Camera-assisted attendance kiosk verification",
  });

  return {
    matched: true,
    actionTaken: result.actionTaken,
    employeeName: employee.fullName,
    employeeCode: employee.employeeCode,
    status: result.record.status,
    timestamp: (
      result.actionTaken === "CHECK_OUT"
        ? result.record.checkOutAt
        : result.record.checkInAt
    )?.toISOString(),
  };
}

export async function reviewAttendanceRequest(
  ctx: TenantContext,
  requestId: string,
  action: "APPROVE" | "REJECT",
  reviewRemarks = ""
) {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new HttpError(400, "Invalid request ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const reqDoc = await AttendanceRequest.findOne({
    _id: new Types.ObjectId(requestId),
    organizationId: orgObjId,
    status: "PENDING",
  });
  if (!reqDoc) {
    throw new HttpError(404, "Pending attendance request not found.", "NOT_FOUND");
  }

  if (action === "REJECT" && !reviewRemarks.trim()) {
    throw new HttpError(400, "Provide a rejection reason.", "REASON_REQUIRED");
  }

  reqDoc.status = action === "APPROVE" ? "APPROVED" : "REJECTED";
  reqDoc.reviewedBy = new Types.ObjectId(ctx.user.id);
  reqDoc.reviewedByName = ctx.user.name;
  reqDoc.reviewRemarks = reviewRemarks.trim();
  reqDoc.reviewedAt = new Date();
  await reqDoc.save();

  if (action === "APPROVE") {
    const employee = await Employee.findById(reqDoc.employeeId).lean();
    if (employee) {
      if (reqDoc.requestType === "LEAVE_REQUEST") {
        await EmployeeLeave.findOneAndUpdate(
          {
            organizationId: orgObjId,
            employeeId: employee._id,
            leaveDate: reqDoc.date,
          },
          {
            $set: {
              branchId: reqDoc.branchId,
              employeeName: employee.fullName,
              leaveType: "Approved Leave",
              reason: reqDoc.reason,
              sourceRequestId: reqDoc._id,
              approvedBy: new Types.ObjectId(ctx.user.id),
              approvedByName: ctx.user.name,
            },
          },
          { upsert: true }
        );

        await Attendance.findOneAndUpdate(
          {
            organizationId: orgObjId,
            employeeId: employee._id,
            attendanceDate: reqDoc.date,
          },
          {
            $set: {
              branchId: reqDoc.branchId,
              employeeName: employee.fullName,
              employeeCode: employee.employeeCode,
              status: "ON_LEAVE",
              method: "MANUAL",
              recordedBy: new Types.ObjectId(ctx.user.id),
              recordedByName: ctx.user.name,
              notes: `Approved leave request ${reqDoc.requestNumber}`,
            },
          },
          { upsert: true }
        );
      } else {
        // Apply approved check-in / check-out / correction
        const timeStr = reqDoc.requestedTime || "09:00";
        const punchDate = new Date(`${reqDoc.date}T${timeStr}:00`);
        const updateSet: Record<string, unknown> = {
          branchId: reqDoc.branchId,
          employeeName: employee.fullName,
          employeeCode: employee.employeeCode,
          status: "PRESENT",
          method: "MANUAL",
          recordedBy: new Types.ObjectId(ctx.user.id),
          recordedByName: ctx.user.name,
          notes: `Approved ${reqDoc.requestType} (${reqDoc.requestNumber})`,
        };
        if (
          reqDoc.requestType === "MISSING_CHECK_IN" ||
          reqDoc.requestType === "ATTENDANCE_CORRECTION"
        ) {
          updateSet.checkInAt = Number.isNaN(punchDate.getTime())
            ? new Date()
            : punchDate;
        }
        if (reqDoc.requestType === "MISSING_CHECK_OUT") {
          updateSet.checkOutAt = Number.isNaN(punchDate.getTime())
            ? new Date()
            : punchDate;
        }
        await Attendance.findOneAndUpdate(
          {
            organizationId: orgObjId,
            employeeId: employee._id,
            attendanceDate: reqDoc.date,
          },
          { $set: updateSet },
          { upsert: true }
        );
      }
    }
  }

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: reqDoc.branchId.toString(),
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action:
      action === "APPROVE"
        ? "ATTENDANCE_REQUEST_APPROVED"
        : "ATTENDANCE_REQUEST_REJECTED",
    entityType: "AttendanceRequest",
    entityId: reqDoc._id.toString(),
    summary: `${ctx.user.name} ${action.toLowerCase()}d ${reqDoc.requestNumber} for ${reqDoc.employeeName}.`,
  });

  return reqDoc;
}

export async function reviewOvertimeRequest(
  ctx: TenantContext,
  requestId: string,
  action: "APPROVE" | "REJECT",
  approvedHours?: number,
  reviewRemarks = ""
) {
  if (!Types.ObjectId.isValid(requestId)) {
    throw new HttpError(400, "Invalid overtime request ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const reqDoc = await OvertimeRequest.findOne({
    _id: new Types.ObjectId(requestId),
    organizationId: orgObjId,
    status: "PENDING",
  });
  if (!reqDoc) {
    throw new HttpError(404, "Pending overtime request not found.", "NOT_FOUND");
  }
  if (action === "REJECT" && !reviewRemarks.trim()) {
    throw new HttpError(400, "Provide a rejection reason.", "REASON_REQUIRED");
  }

  // Note: Approval records approved hours ONLY; never auto-creates salary payments
  reqDoc.status = action === "APPROVE" ? "APPROVED" : "REJECTED";
  reqDoc.approvedHours =
    action === "APPROVE" ? approvedHours ?? reqDoc.requestedHours : 0;
  reqDoc.reviewedBy = new Types.ObjectId(ctx.user.id);
  reqDoc.reviewedByName = ctx.user.name;
  reqDoc.reviewRemarks = reviewRemarks.trim();
  reqDoc.reviewedAt = new Date();
  await reqDoc.save();

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: reqDoc.branchId.toString(),
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action:
      action === "APPROVE"
        ? "OVERTIME_REQUEST_APPROVED"
        : "OVERTIME_REQUEST_REJECTED",
    entityType: "OvertimeRequest",
    entityId: reqDoc._id.toString(),
    summary: `${ctx.user.name} ${action.toLowerCase()}d overtime ${reqDoc.requestNumber} (${reqDoc.approvedHours}h) for ${reqDoc.employeeName}.`,
  });

  return reqDoc;
}

export async function recordSalaryPayment(
  ctx: TenantContext,
  salaryRecordId: string,
  input: {
    amount: number;
    paymentMethod: ExpensePaymentMethod;
    paymentReference?: string;
    idempotencyKey: string;
    notes?: string;
  }
) {
  if (!Types.ObjectId.isValid(salaryRecordId)) {
    throw new HttpError(400, "Invalid salary record ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const amountMinor = toMinor(input.amount);
  if (amountMinor <= 0) {
    throw new HttpError(400, "Payment amount must be positive.", "INVALID_AMOUNT");
  }

  const dup = await SalaryPayment.findOne({
    organizationId: orgObjId,
    idempotencyKey: input.idempotencyKey,
  }).lean();
  if (dup) return { payment: dup, deduplicated: true };

  const payment = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const record = await SalaryRecord.findOne(
      { _id: new Types.ObjectId(salaryRecordId), organizationId: orgObjId },
      null,
      opts
    );
    if (!record) {
      throw new HttpError(404, "Salary record not found.", "NOT_FOUND");
    }
    if (record.status === "PAID" || record.remainingMinor <= 0) {
      throw new HttpError(
        409,
        `Salary for ${record.employeeName} (${record.salaryPeriod}) is already fully paid.`,
        "ALREADY_PAID"
      );
    }
    if (amountMinor > record.remainingMinor) {
      throw new HttpError(
        400,
        `Payment exceeds remaining payable balance of ${(
          record.remainingMinor / 100
        ).toLocaleString()} ${ctx.organization.currency}.`,
        "OVERPAYMENT_BLOCKED"
      );
    }

    record.amountPaidMinor += amountMinor;
    record.remainingMinor -= amountMinor;
    record.status = record.remainingMinor === 0 ? "PAID" : "PARTIALLY_PAID";
    await record.save(opts);

    const count = await SalaryPayment.countDocuments({ organizationId: orgObjId });
    const receiptNumber = await generateNextSequenceCode("SAL", count);

    const [created] = await SalaryPayment.create(
      [
        {
          organizationId: orgObjId,
          branchId: record.branchId,
          salaryRecordId: record._id,
          employeeId: record.employeeId,
          employeeName: record.employeeName,
          salaryPeriod: record.salaryPeriod,
          receiptNumber,
          idempotencyKey: input.idempotencyKey,
          amountMinor,
          paymentMethod: input.paymentMethod,
          paymentReference: input.paymentReference || "",
          paidAt: new Date(),
          recordedBy: new Types.ObjectId(ctx.user.id),
          recordedByName: ctx.user.name,
          notes: input.notes || "",
        },
      ],
      opts
    );

    await emitFinancialEvent({
      organizationId: ctx.organizationId,
      branchId: record.branchId.toString(),
      eventRef: `SALARY_PAYMENT:${created._id.toString()}`,
      eventType: "SALARY_PAYMENT",
      sourceModule: "salary_payments",
      sourceRecordId: created._id.toString(),
      sourceReference: receiptNumber,
      amountMinor,
      currency: ctx.organization.currency,
      paymentMethod: input.paymentMethod,
      accountHint: "Payroll Expense",
      recordedBy: ctx.user.id,
      recordedByName: ctx.user.name,
      notes: `Salary payment (${record.salaryPeriod}) to ${record.employeeName}`,
      session,
    });

    return created.toObject();
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: payment.branchId.toString(),
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "SALARY_PAYMENT_RECORDED",
    entityType: "SalaryPayment",
    entityId: payment._id.toString(),
    summary: `${ctx.user.name} recorded salary payment ${payment.receiptNumber} (${(
      amountMinor / 100
    ).toLocaleString()} ${ctx.organization.currency}) to ${payment.employeeName}.`,
  });

  return { payment, deduplicated: false };
}
