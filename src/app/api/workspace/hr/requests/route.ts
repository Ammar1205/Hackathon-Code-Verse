import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  resolveAuthorizedBranchFilter,
} from "@/lib/tenant";
import {
  attendanceRequestCreateSchema,
  overtimeRequestCreateSchema,
} from "@/lib/validators-stage3";
import {
  AttendanceRequest,
  Branch,
  Employee,
  OvertimeRequest,
} from "@/models";
import { generateNextSequenceCode } from "@/services/inventory.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["overtime_requests", "attendance", "employees"],
      "canView"
    );
    await connectDB();

    const isAdmin = ctx.user.role === "ADMIN" || ctx.user.role === "SUPER_ADMIN";
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const { searchParams } = new URL(request.url);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );
    const status = searchParams.get("status");

    const filter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) filter.branchId = { $in: branchFilter };
    if (status && status !== "ALL") filter.status = status;

    // Team members only see their own requests
    let linkedEmployee: { _id: Types.ObjectId; fullName: string; employeeCode: string; branchId: Types.ObjectId } | null = null;
    if (!isAdmin) {
      const emp = await Employee.findOne({
        organizationId: orgObjId,
        linkedUserId: new Types.ObjectId(ctx.user.id),
      })
        .select("_id fullName employeeCode branchId")
        .lean();
      linkedEmployee = emp;
      if (emp) {
        filter.$or = [
          { employeeId: emp._id },
          { submittedBy: new Types.ObjectId(ctx.user.id) },
        ];
      } else {
        filter.submittedBy = new Types.ObjectId(ctx.user.id);
      }
    }

    const [attendanceRequests, overtimeRequests, employees, branches] =
      await Promise.all([
        AttendanceRequest.find(filter).sort({ createdAt: -1 }).limit(150).lean(),
        OvertimeRequest.find(filter).sort({ createdAt: -1 }).limit(150).lean(),
        isAdmin
          ? Employee.find({ organizationId: orgObjId, status: "ACTIVE" })
              .select("_id fullName employeeCode branchId")
              .sort({ fullName: 1 })
              .lean()
          : Promise.resolve(linkedEmployee ? [linkedEmployee] : []),
        Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
      ]);

    const branchMap = new Map(
      branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
    );
    const empCodeMap = new Map(
      employees.map((e) => [e._id.toString(), e.employeeCode])
    );

    return NextResponse.json({
      isAdmin,
      employees: employees.map((e) => ({
        id: e._id.toString(),
        fullName: e.fullName,
        employeeCode: e.employeeCode,
        branchId: e.branchId.toString(),
      })),
      summary: {
        pendingAttendance: attendanceRequests.filter((r) => r.status === "PENDING")
          .length,
        pendingOvertime: overtimeRequests.filter((r) => r.status === "PENDING")
          .length,
        approvedOvertimeHours: overtimeRequests
          .filter((r) => r.status === "APPROVED")
          .reduce((s, r) => s + (r.approvedHours || 0), 0),
      },
      attendanceRequests: attendanceRequests.map((r) => ({
        id: r._id.toString(),
        requestNumber: r.requestNumber,
        employeeId: r.employeeId.toString(),
        employeeName: r.employeeName,
        employeeCode: empCodeMap.get(r.employeeId.toString()) ?? "",
        branchName: branchMap.get(r.branchId.toString()) ?? "Branch",
        requestType: r.requestType,
        date: r.date,
        requestedTime: r.requestedTime,
        reason: r.reason,
        attachmentUrl: r.attachmentUrl ?? null,
        status: r.status,
        reviewedByName: r.reviewedByName ?? "",
        reviewRemarks: r.reviewRemarks,
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      })),
      overtimeRequests: overtimeRequests.map((r) => ({
        id: r._id.toString(),
        requestNumber: r.requestNumber,
        employeeId: r.employeeId.toString(),
        employeeName: r.employeeName,
        employeeCode: empCodeMap.get(r.employeeId.toString()) ?? "",
        branchName: branchMap.get(r.branchId.toString()) ?? "Branch",
        date: r.date,
        requestedHours: r.requestedHours,
        approvedHours: r.approvedHours ?? 0,
        reason: r.reason,
        attachmentUrl: r.attachmentUrl ?? null,
        status: r.status,
        reviewedByName: r.reviewedByName ?? "",
        reviewRemarks: r.reviewRemarks,
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["overtime_requests", "attendance"],
      "canCreate"
    );
    await connectDB();

    const body = await request.json();
    const kind = body.kind === "OVERTIME" ? "OVERTIME" : "ATTENDANCE";
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const isAdmin = ctx.user.role === "ADMIN" || ctx.user.role === "SUPER_ADMIN";

    // Resolve target employee (team members always submit for their linked employee)
    let employee = null;
    if (isAdmin && body.employeeId && Types.ObjectId.isValid(body.employeeId)) {
      employee = await Employee.findOne({
        _id: new Types.ObjectId(body.employeeId),
        organizationId: orgObjId,
      }).lean();
    } else {
      employee = await Employee.findOne({
        organizationId: orgObjId,
        linkedUserId: new Types.ObjectId(ctx.user.id),
      }).lean();
    }

    if (!employee) {
      throw new HttpError(
        400,
        isAdmin
          ? "Select an employee for this request."
          : "Your login is not linked to an employee profile yet. Ask your administrator to link your account.",
        "EMPLOYEE_NOT_LINKED"
      );
    }

    if (kind === "OVERTIME") {
      const parsed = overtimeRequestCreateSchema.safeParse(body);
      if (!parsed.success) {
        throw new HttpError(
          400,
          parsed.error.issues[0]?.message || "Invalid overtime request.",
          "VALIDATION_ERROR"
        );
      }
      const count = await OvertimeRequest.countDocuments({
        organizationId: orgObjId,
      });
      const requestNumber = await generateNextSequenceCode("OTR", count);
      const created = await OvertimeRequest.create({
        organizationId: orgObjId,
        branchId: employee.branchId,
        employeeId: employee._id,
        employeeName: employee.fullName,
        requestNumber,
        date: parsed.data.date,
        requestedHours: parsed.data.requestedHours,
        approvedHours: null,
        reason: parsed.data.reason,
        attachmentUrl: parsed.data.attachmentUrl || null,
        status: "PENDING",
        submittedBy: new Types.ObjectId(ctx.user.id),
        submittedByName: ctx.user.name,
      });

      await writeAuditLog({
        organizationId: ctx.organizationId,
        branchId: employee.branchId.toString(),
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        actorRole: ctx.user.role,
        action: "OVERTIME_REQUEST_SUBMITTED",
        entityType: "OvertimeRequest",
        entityId: created._id.toString(),
        summary: `Submitted overtime request ${requestNumber} (${parsed.data.requestedHours}h) for ${employee.fullName}.`,
      });

      return NextResponse.json(
        { requestNumber, id: created._id.toString() },
        { status: 201 }
      );
    }

    const parsed = attendanceRequestCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid attendance request.",
        "VALIDATION_ERROR"
      );
    }

    const count = await AttendanceRequest.countDocuments({
      organizationId: orgObjId,
    });
    const requestNumber = await generateNextSequenceCode("ATR", count);
    const created = await AttendanceRequest.create({
      organizationId: orgObjId,
      branchId: employee.branchId,
      employeeId: employee._id,
      employeeName: employee.fullName,
      requestNumber,
      requestType: parsed.data.requestType,
      date: parsed.data.date,
      requestedTime: parsed.data.requestedTime,
      reason: parsed.data.reason,
      attachmentUrl: parsed.data.attachmentUrl || null,
      status: "PENDING",
      submittedBy: new Types.ObjectId(ctx.user.id),
      submittedByName: ctx.user.name,
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: employee.branchId.toString(),
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "ATTENDANCE_REQUEST_SUBMITTED",
      entityType: "AttendanceRequest",
      entityId: created._id.toString(),
      summary: `Submitted ${parsed.data.requestType} request ${requestNumber} for ${employee.fullName}.`,
    });

    return NextResponse.json(
      { requestNumber, id: created._id.toString() },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
