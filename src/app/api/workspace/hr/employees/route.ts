import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireOrgAdminWithModule,
  resolveAuthorizedBranchFilter,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { employeeInputSchema } from "@/lib/validators-stage3";
import { toMinor } from "@/lib/money";
import {
  Attendance,
  AttendanceRequest,
  BiometricEnrollment,
  Branch,
  Department,
  Employee,
} from "@/models";
import { formatOrgDateYYYYMMDD } from "@/services/hr.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["employees", "attendance", "salary_payments", "overtime_requests"],
      "canView"
    );
    await connectDB();

    const isHrAdmin = ctx.user.role === "ADMIN" || ctx.user.role === "SUPER_ADMIN";
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const { searchParams } = new URL(request.url);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );

    const search = searchParams.get("search")?.trim();
    const status = searchParams.get("status");
    const departmentId = searchParams.get("departmentId");
    const employmentType = searchParams.get("employmentType");

    const filter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) filter.branchId = { $in: branchFilter };
    if (status && status !== "ALL") filter.status = status;
    if (employmentType && employmentType !== "ALL") filter.employmentType = employmentType;
    if (departmentId && departmentId !== "ALL" && Types.ObjectId.isValid(departmentId)) {
      filter.departmentId = new Types.ObjectId(departmentId);
    }
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: "i" } },
        { employeeCode: { $regex: search, $options: "i" } },
        { designation: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
      ];
    }

    const todayStr = formatOrgDateYYYYMMDD(new Date(), ctx.organization.timezone);

    const [
      employees,
      allOrgCount,
      activeOrgCount,
      onLeaveOrgCount,
      todayAttendance,
      pendingRequests,
      enrollments,
      branches,
      departments,
    ] = await Promise.all([
      Employee.find(filter).sort({ createdAt: -1 }).lean(),
      Employee.countDocuments({ organizationId: orgObjId }),
      Employee.countDocuments({ organizationId: orgObjId, status: "ACTIVE" }),
      Employee.countDocuments({ organizationId: orgObjId, status: "ON_LEAVE" }),
      Attendance.find({ organizationId: orgObjId, attendanceDate: todayStr }).lean(),
      AttendanceRequest.countDocuments({
        organizationId: orgObjId,
        status: "PENDING",
      }),
      BiometricEnrollment.find({ organizationId: orgObjId })
        .select("employeeId enrolledAt")
        .lean(),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
      Department.find({ organizationId: orgObjId, status: "ACTIVE" })
        .select("_id name branchId")
        .lean(),
    ]);

    const branchMap = new Map(branches.map((b) => [b._id.toString(), b]));
    const deptMap = new Map(departments.map((d) => [d._id.toString(), d.name]));
    const bioSet = new Set(enrollments.map((e) => e.employeeId.toString()));

    const presentToday = todayAttendance.filter(
      (a) => a.status === "PRESENT" || a.status === "LATE" || a.status === "HALF_DAY"
    ).length;
    const onLeaveToday =
      todayAttendance.filter((a) => a.status === "ON_LEAVE").length + onLeaveOrgCount;
    const absentToday = Math.max(0, activeOrgCount - presentToday - onLeaveToday);

    return NextResponse.json({
      isHrAdmin,
      summary: {
        totalEmployees: allOrgCount,
        activeEmployees: activeOrgCount,
        presentToday,
        absentToday,
        onLeave: onLeaveToday,
        pendingAttendanceRequests: pendingRequests,
      },
      branches: branches.map((b) => ({
        id: b._id.toString(),
        name: b.name,
        code: b.code,
      })),
      departments: departments.map((d) => ({
        id: d._id.toString(),
        name: d.name,
        branchId: d.branchId ? d.branchId.toString() : null,
      })),
      employees: employees.map((e) => {
        const br = branchMap.get(e.branchId.toString());
        const base = {
          id: e._id.toString(),
          employeeCode: e.employeeCode,
          fullName: e.fullName,
          profilePictureUrl: e.profilePictureUrl ?? null,
          phone: e.phone,
          email: e.email,
          branchId: e.branchId.toString(),
          branchName: br ? `${br.name} (${br.code})` : "Branch",
          departmentId: e.departmentId ? e.departmentId.toString() : null,
          departmentName: e.departmentId
            ? deptMap.get(e.departmentId.toString()) ?? "—"
            : "—",
          designation: e.designation,
          employmentType: e.employmentType,
          status: e.status,
          joiningDate: e.joiningDate.toISOString(),
          linkedUserId: e.linkedUserId ? e.linkedUserId.toString() : null,
          hasBiometricEnrollment: bioSet.has(e._id.toString()),
          createdAt: e.createdAt.toISOString(),
        };

        // Restrict sensitive personal & salary info to authorized HR admins
        if (!isHrAdmin) {
          return base;
        }
        return {
          ...base,
          basicSalaryMinor: e.basicSalaryMinor,
          nationalId: e.nationalId,
          gender: e.gender,
          address: e.address,
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireOrgAdminWithModule("employees");
    await connectDB();

    const body = await request.json();
    const parsed = employeeInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid employee data.",
        "VALIDATION_ERROR"
      );
    }

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);
    const code = parsed.data.employeeCode.toUpperCase();

    const existing = await Employee.findOne({
      organizationId: orgObjId,
      employeeCode: code,
    }).lean();
    if (existing) {
      throw new HttpError(
        409,
        `Employee ID "${code}" is already in use.`,
        "DUPLICATE_EMPLOYEE_CODE"
      );
    }

    let departmentObjId: Types.ObjectId | null = null;
    if (parsed.data.departmentId && Types.ObjectId.isValid(parsed.data.departmentId)) {
      const dept = await Department.findOne({
        _id: new Types.ObjectId(parsed.data.departmentId),
        organizationId: orgObjId,
      }).lean();
      if (dept) departmentObjId = dept._id;
    }

    const created = await Employee.create({
      organizationId: orgObjId,
      branchId: new Types.ObjectId(branchId),
      departmentId: departmentObjId,
      employeeCode: code,
      fullName: parsed.data.fullName,
      profilePictureUrl: parsed.data.profilePictureUrl || null,
      fatherName: parsed.data.fatherName,
      motherName: parsed.data.motherName,
      nationalId: parsed.data.nationalId,
      gender: parsed.data.gender,
      maritalStatus: parsed.data.maritalStatus,
      dateOfBirth: parsed.data.dateOfBirth ? new Date(parsed.data.dateOfBirth) : null,
      religion: parsed.data.religion,
      nationality: parsed.data.nationality,
      phone: parsed.data.phone,
      email: parsed.data.email,
      address: parsed.data.address,
      emergencyContactName: parsed.data.emergencyContactName,
      emergencyContactPhone: parsed.data.emergencyContactPhone,
      emergencyContactRelation: parsed.data.emergencyContactRelation,
      joiningDate: parsed.data.joiningDate
        ? new Date(parsed.data.joiningDate)
        : new Date(),
      designation: parsed.data.designation,
      employmentType: parsed.data.employmentType,
      status: parsed.data.status,
      basicSalaryMinor: toMinor(parsed.data.basicSalary),
      notes: parsed.data.notes,
      linkedUserId: null,
      createdBy: new Types.ObjectId(ctx.user.id),
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "EMPLOYEE_CREATED",
      entityType: "Employee",
      entityId: created._id.toString(),
      summary: `Created employee ${created.fullName} (${created.employeeCode}).`,
    });

    return NextResponse.json(
      {
        employee: {
          id: created._id.toString(),
          employeeCode: created.employeeCode,
          fullName: created.fullName,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
