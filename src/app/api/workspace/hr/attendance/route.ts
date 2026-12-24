import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireModuleAccess,
  requireOrgAdminWithModule,
  resolveAuthorizedBranchFilter,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { attendancePunchSchema } from "@/lib/validators-stage3";
import {
  Attendance,
  Branch,
  Employee,
  EmployeeLeave,
  Organization,
} from "@/models";
import {
  formatOrgDateYYYYMMDD,
  recordAttendanceAction,
} from "@/services/hr.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireModuleAccess("attendance", "canView");
    await connectDB();

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const { searchParams } = new URL(request.url);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );

    const tz = ctx.organization.timezone || "Asia/Karachi";
    const todayStr = formatOrgDateYYYYMMDD(new Date(), tz);
    const date = searchParams.get("date") || todayStr;
    const month = searchParams.get("month") || todayStr.slice(0, 7);
    const employeeId = searchParams.get("employeeId");
    const status = searchParams.get("status");

    const baseFilter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) baseFilter.branchId = { $in: branchFilter };

    const dailyFilter: Record<string, unknown> = {
      ...baseFilter,
      attendanceDate: date,
    };
    if (employeeId && employeeId !== "ALL" && Types.ObjectId.isValid(employeeId)) {
      dailyFilter.employeeId = new Types.ObjectId(employeeId);
    }
    if (status && status !== "ALL") {
      dailyFilter.status = status;
    }

    const monthFilter: Record<string, unknown> = {
      ...baseFilter,
      attendanceDate: { $regex: `^${month}` },
    };
    if (employeeId && employeeId !== "ALL" && Types.ObjectId.isValid(employeeId)) {
      monthFilter.employeeId = new Types.ObjectId(employeeId);
    }

    const empFilter: Record<string, unknown> = {
      organizationId: orgObjId,
      status: { $in: ["ACTIVE", "ON_LEAVE"] },
    };
    if (branchFilter) empFilter.branchId = { $in: branchFilter };

    const [
      orgDoc,
      employees,
      dailyRecords,
      monthlyRecords,
      leaves,
      branches,
    ] = await Promise.all([
      Organization.findById(orgObjId).select("attendanceConfig timezone").lean(),
      Employee.find(empFilter)
        .select("_id employeeCode fullName branchId designation status")
        .sort({ fullName: 1 })
        .lean(),
      Attendance.find(dailyFilter).sort({ createdAt: -1 }).lean(),
      Attendance.find(monthFilter)
        .sort({ attendanceDate: -1, employeeName: 1 })
        .limit(500)
        .lean(),
      EmployeeLeave.find(baseFilter).sort({ leaveDate: -1 }).limit(100).lean(),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
    ]);

    const branchMap = new Map(branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`]));
    const presentCount = dailyRecords.filter(
      (r) => r.status === "PRESENT" || r.status === "HALF_DAY"
    ).length;
    const lateCount = dailyRecords.filter((r) => r.status === "LATE").length;
    const leaveCount = dailyRecords.filter((r) => r.status === "ON_LEAVE").length;
    const checkedInCount = dailyRecords.filter(
      (r) => r.checkInAt && !r.checkOutAt
    ).length;
    const totalWorkingMinutes = dailyRecords.reduce(
      (sum, r) => sum + (r.totalWorkingMinutes || 0),
      0
    );
    const activeEmployeesCount = employees.filter((e) => e.status === "ACTIVE").length;
    const absentCount = Math.max(
      0,
      activeEmployeesCount - (presentCount + lateCount + leaveCount)
    );

    return NextResponse.json({
      date,
      month,
      timezone: orgDoc?.timezone || tz,
      attendanceConfig: orgDoc?.attendanceConfig ?? {
        workStartTime: "09:00",
        workEndTime: "18:00",
        lateThresholdMinutes: 15,
      },
      summary: {
        presentToday: presentCount + lateCount,
        absentToday: absentCount,
        lateArrivals: lateCount,
        onLeave: leaveCount,
        checkedInNow: checkedInCount,
        totalWorkingHours: Number((totalWorkingMinutes / 60).toFixed(1)),
      },
      employees: employees.map((e) => ({
        id: e._id.toString(),
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        designation: e.designation,
        branchId: e.branchId.toString(),
        branchName: branchMap.get(e.branchId.toString()) ?? "Branch",
      })),
      dailyRecords: dailyRecords.map((r) => ({
        id: r._id.toString(),
        employeeId: r.employeeId.toString(),
        employeeName: r.employeeName,
        employeeCode: r.employeeCode,
        branchId: r.branchId.toString(),
        branchName: branchMap.get(r.branchId.toString()) ?? "Branch",
        attendanceDate: r.attendanceDate,
        checkInAt: r.checkInAt ? r.checkInAt.toISOString() : null,
        checkOutAt: r.checkOutAt ? r.checkOutAt.toISOString() : null,
        totalWorkingMinutes: r.totalWorkingMinutes,
        status: r.status,
        method: r.method,
        recordedByName: r.recordedByName,
        notes: r.notes,
      })),
      monthlyRecords: monthlyRecords.map((r) => ({
        id: r._id.toString(),
        employeeId: r.employeeId.toString(),
        employeeName: r.employeeName,
        employeeCode: r.employeeCode,
        branchName: branchMap.get(r.branchId.toString()) ?? "Branch",
        attendanceDate: r.attendanceDate,
        checkInAt: r.checkInAt ? r.checkInAt.toISOString() : null,
        checkOutAt: r.checkOutAt ? r.checkOutAt.toISOString() : null,
        totalWorkingMinutes: r.totalWorkingMinutes,
        status: r.status,
        method: r.method,
      })),
      leaves: leaves.map((l) => ({
        id: l._id.toString(),
        employeeName: l.employeeName,
        leaveDate: l.leaveDate,
        leaveType: l.leaveType,
        reason: l.reason,
        approvedByName: l.approvedByName,
        branchName: branchMap.get(l.branchId.toString()) ?? "Branch",
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("attendance", "canCreate");
    await connectDB();

    const body = await request.json();
    const parsed = attendancePunchSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid attendance action.",
        "VALIDATION_ERROR"
      );
    }

    if (
      parsed.data.action === "MARK_STATUS" &&
      ctx.user.role === "TEAM_MEMBER"
    ) {
      throw new HttpError(
        403,
        "Only administrators can manually override attendance status.",
        "ADMIN_REQUIRED"
      );
    }

    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);
    const { record, actionTaken } = await recordAttendanceAction(ctx, {
      employeeId: parsed.data.employeeId,
      branchId,
      action: parsed.data.action,
      date: parsed.data.date,
      status: parsed.data.status,
      method: "MANUAL",
      notes: parsed.data.notes,
    });

    return NextResponse.json({
      actionTaken,
      record: {
        id: record._id.toString(),
        employeeName: record.employeeName,
        attendanceDate: record.attendanceDate,
        status: record.status,
        checkInAt: record.checkInAt ? record.checkInAt.toISOString() : null,
        checkOutAt: record.checkOutAt ? record.checkOutAt.toISOString() : null,
        totalWorkingMinutes: record.totalWorkingMinutes,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const ctx = await requireOrgAdminWithModule("attendance");
    await connectDB();

    const body = await request.json();
    const workStartTime = String(body.workStartTime || "09:00");
    const workEndTime = String(body.workEndTime || "18:00");
    const lateThresholdMinutes = Math.max(
      0,
      Math.min(180, Number(body.lateThresholdMinutes ?? 15))
    );

    if (!/^\d{2}:\d{2}$/.test(workStartTime) || !/^\d{2}:\d{2}$/.test(workEndTime)) {
      throw new HttpError(400, "Times must use HH:mm format.", "INVALID_TIME");
    }

    await Organization.findByIdAndUpdate(ctx.organizationId, {
      $set: {
        attendanceConfig: {
          workStartTime,
          workEndTime,
          lateThresholdMinutes,
        },
      },
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "ATTENDANCE_CONFIG_UPDATED",
      entityType: "Organization",
      entityId: ctx.organizationId,
      summary: `Updated attendance schedule (${workStartTime}–${workEndTime}, late after ${lateThresholdMinutes}m).`,
    });

    return NextResponse.json({
      attendanceConfig: {
        workStartTime,
        workEndTime,
        lateThresholdMinutes,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
