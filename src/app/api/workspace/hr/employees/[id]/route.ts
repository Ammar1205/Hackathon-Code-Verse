import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireOrgAdminWithModule,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { employeeInputSchema } from "@/lib/validators-stage3";
import { toMinor } from "@/lib/money";
import {
  Attendance,
  BiometricEnrollment,
  Branch,
  Department,
  Employee,
  OvertimeRequest,
  SalaryPayment,
  SalaryRecord,
  User,
} from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["employees", "attendance", "salary_payments"],
      "canView"
    );
    await connectDB();

    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid employee ID.", "INVALID_ID");
    }

    const isHrAdmin = ctx.user.role === "ADMIN" || ctx.user.role === "SUPER_ADMIN";
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const emp = await Employee.findOne({
      _id: new Types.ObjectId(id),
      organizationId: orgObjId,
    }).lean();
    if (!emp) {
      throw new HttpError(404, "Employee not found.", "NOT_FOUND");
    }

    // Team members may only view their own linked employee profile
    const isSelf = emp.linkedUserId?.toString() === ctx.user.id;
    if (!isHrAdmin && !isSelf) {
      throw new HttpError(
        403,
        "You can only view your own employee profile.",
        "HR_FORBIDDEN"
      );
    }

    const [
      branch,
      department,
      enrollment,
      linkedUser,
      attendanceHistory,
      overtimeRequests,
      salaryRecords,
      salaryPayments,
    ] = await Promise.all([
      Branch.findById(emp.branchId).select("name code").lean(),
      emp.departmentId
        ? Department.findById(emp.departmentId).select("name").lean()
        : null,
      BiometricEnrollment.findOne({
        organizationId: orgObjId,
        employeeId: emp._id,
      })
        .select("createdAt updatedAt enrolledByName consentAt")
        .lean(),
      emp.linkedUserId
        ? User.findById(emp.linkedUserId).select("username email status role").lean()
        : null,
      Attendance.find({ organizationId: orgObjId, employeeId: emp._id })
        .sort({ attendanceDate: -1 })
        .limit(45)
        .lean(),
      OvertimeRequest.find({ organizationId: orgObjId, employeeId: emp._id })
        .sort({ createdAt: -1 })
        .limit(25)
        .lean(),
      isHrAdmin
        ? SalaryRecord.find({ organizationId: orgObjId, employeeId: emp._id })
            .sort({ salaryPeriod: -1 })
            .limit(18)
            .lean()
        : Promise.resolve([]),
      isHrAdmin
        ? SalaryPayment.find({ organizationId: orgObjId, employeeId: emp._id })
            .sort({ paidAt: -1 })
            .limit(30)
            .lean()
        : Promise.resolve([]),
    ]);

    return NextResponse.json({
      isHrAdmin,
      employee: {
        id: emp._id.toString(),
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        profilePictureUrl: emp.profilePictureUrl ?? null,
        phone: emp.phone,
        email: emp.email,
        address: emp.address,
        branchId: emp.branchId.toString(),
        branchName: branch ? `${branch.name} (${branch.code})` : "Branch",
        departmentId: emp.departmentId ? emp.departmentId.toString() : null,
        departmentName: department?.name ?? "—",
        designation: emp.designation,
        employmentType: emp.employmentType,
        status: emp.status,
        joiningDate: emp.joiningDate.toISOString(),
        notes: isHrAdmin ? emp.notes : "",
        // Sensitive personal & salary fields strictly restricted to HR admins
        ...(isHrAdmin
          ? {
              fatherName: emp.fatherName,
              motherName: emp.motherName,
              nationalId: emp.nationalId,
              gender: emp.gender,
              maritalStatus: emp.maritalStatus,
              dateOfBirth: emp.dateOfBirth ? emp.dateOfBirth.toISOString() : null,
              religion: emp.religion,
              nationality: emp.nationality,
              emergencyContactName: emp.emergencyContactName,
              emergencyContactPhone: emp.emergencyContactPhone,
              emergencyContactRelation: emp.emergencyContactRelation,
              basicSalaryMinor: emp.basicSalaryMinor,
            }
          : {}),
        linkedUser: linkedUser
          ? {
              id: linkedUser._id.toString(),
              username: linkedUser.username,
              email: linkedUser.email,
              status: linkedUser.status,
              role: linkedUser.role,
            }
          : null,
        biometricEnrollment: enrollment
          ? {
              enrolled: true,
              enrolledAt: (enrollment.updatedAt || enrollment.createdAt).toISOString(),
              enrolledByName: enrollment.enrolledByName,
              consentGivenAt: enrollment.consentAt.toISOString(),
            }
          : { enrolled: false },
      },
      attendanceHistory: attendanceHistory.map((a) => ({
        id: a._id.toString(),
        attendanceDate: a.attendanceDate,
        checkInAt: a.checkInAt ? a.checkInAt.toISOString() : null,
        checkOutAt: a.checkOutAt ? a.checkOutAt.toISOString() : null,
        totalWorkingMinutes: a.totalWorkingMinutes,
        status: a.status,
        method: a.method,
        notes: a.notes,
      })),
      overtimeRequests: overtimeRequests.map((o) => ({
        id: o._id.toString(),
        requestNumber: o.requestNumber,
        date: o.date,
        requestedHours: o.requestedHours,
        approvedHours: o.approvedHours,
        reason: o.reason,
        status: o.status,
        reviewedByName: o.reviewedByName,
        reviewRemarks: o.reviewRemarks,
        createdAt: o.createdAt.toISOString(),
      })),
      salaryRecords: salaryRecords.map((s) => ({
        id: s._id.toString(),
        salaryPeriod: s.salaryPeriod,
        basicSalaryMinor: s.basicSalaryMinor,
        allowancesMinor: s.allowancesMinor,
        overtimeAmountMinor: s.overtimeAmountMinor,
        deductionsMinor: s.deductionsMinor,
        netPayableMinor: s.netPayableMinor,
        amountPaidMinor: s.amountPaidMinor,
        remainingMinor: s.remainingMinor,
        status: s.status,
      })),
      salaryPayments: salaryPayments.map((p) => ({
        id: p._id.toString(),
        receiptNumber: p.receiptNumber,
        salaryPeriod: p.salaryPeriod,
        amountMinor: p.amountMinor,
        paymentMethod: p.paymentMethod,
        paymentReference: p.paymentReference,
        paidAt: p.paidAt.toISOString(),
        recordedByName: p.recordedByName,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdminWithModule("employees");
    await connectDB();

    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid employee ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = employeeInputSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid employee update.",
        "VALIDATION_ERROR"
      );
    }

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const emp = await Employee.findOne({
      _id: new Types.ObjectId(id),
      organizationId: orgObjId,
    });
    if (!emp) {
      throw new HttpError(404, "Employee not found.", "NOT_FOUND");
    }

    const data = parsed.data;
    if (data.employeeCode) {
      const nextCode = data.employeeCode.toUpperCase();
      if (nextCode !== emp.employeeCode) {
        const dup = await Employee.findOne({
          organizationId: orgObjId,
          employeeCode: nextCode,
          _id: { $ne: emp._id },
        }).lean();
        if (dup) {
          throw new HttpError(
            409,
            `Employee ID "${nextCode}" already exists.`,
            "DUPLICATE_EMPLOYEE_CODE"
          );
        }
        emp.employeeCode = nextCode;
      }
    }

    if (data.branchId) {
      const validBranch = await resolveAuthorizedBranchId(ctx, data.branchId);
      emp.branchId = new Types.ObjectId(validBranch);
    }
    if (data.departmentId !== undefined) {
      emp.departmentId =
        data.departmentId && Types.ObjectId.isValid(data.departmentId)
          ? new Types.ObjectId(data.departmentId)
          : null;
    }

    if (data.fullName !== undefined) emp.fullName = data.fullName;
    if (data.profilePictureUrl !== undefined)
      emp.profilePictureUrl = data.profilePictureUrl || null;
    if (data.fatherName !== undefined) emp.fatherName = data.fatherName;
    if (data.motherName !== undefined) emp.motherName = data.motherName;
    if (data.nationalId !== undefined) emp.nationalId = data.nationalId;
    if (data.gender !== undefined) emp.gender = data.gender;
    if (data.maritalStatus !== undefined) emp.maritalStatus = data.maritalStatus;
    if (data.dateOfBirth !== undefined) {
      emp.dateOfBirth = data.dateOfBirth ? new Date(data.dateOfBirth) : null;
    }
    if (data.religion !== undefined) emp.religion = data.religion;
    if (data.nationality !== undefined) emp.nationality = data.nationality;
    if (data.phone !== undefined) emp.phone = data.phone;
    if (data.email !== undefined) emp.email = data.email;
    if (data.address !== undefined) emp.address = data.address;
    if (data.emergencyContactName !== undefined)
      emp.emergencyContactName = data.emergencyContactName;
    if (data.emergencyContactPhone !== undefined)
      emp.emergencyContactPhone = data.emergencyContactPhone;
    if (data.emergencyContactRelation !== undefined)
      emp.emergencyContactRelation = data.emergencyContactRelation;
    if (data.joiningDate !== undefined)
      emp.joiningDate = new Date(data.joiningDate);
    if (data.designation !== undefined) emp.designation = data.designation;
    if (data.employmentType !== undefined)
      emp.employmentType = data.employmentType;
    if (data.status !== undefined) emp.status = data.status;
    if (data.basicSalary !== undefined)
      emp.basicSalaryMinor = toMinor(data.basicSalary);
    if (data.notes !== undefined) emp.notes = data.notes;

    await emp.save();

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: emp.branchId.toString(),
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "EMPLOYEE_UPDATED",
      entityType: "Employee",
      entityId: emp._id.toString(),
      summary: `Updated employee profile for ${emp.fullName} (${emp.employeeCode}).`,
    });

    return NextResponse.json({
      employee: {
        id: emp._id.toString(),
        employeeCode: emp.employeeCode,
        fullName: emp.fullName,
        status: emp.status,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
