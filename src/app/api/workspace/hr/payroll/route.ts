import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireOrgAdminWithModule,
  resolveAuthorizedBranchFilter,
} from "@/lib/tenant";
import { salaryRecordUpsertSchema } from "@/lib/validators-stage3";
import { toMinor } from "@/lib/money";
import {
  Branch,
  Employee,
  OvertimeRequest,
  SalaryPayment,
  SalaryRecord,
} from "@/models";
import { formatOrgDateYYYYMMDD } from "@/services/hr.service";
import { emitFinancialEvent } from "@/services/financial-event.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    // Salary & payroll management is restricted to organization administrators
    const ctx = await requireOrgAdminWithModule("salary_payments");
    await connectDB();

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const { searchParams } = new URL(request.url);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );
    const todayStr = formatOrgDateYYYYMMDD(new Date(), ctx.organization.timezone);
    const period = searchParams.get("period") || todayStr.slice(0, 7);
    const status = searchParams.get("status");

    const recordFilter: Record<string, unknown> = {
      organizationId: orgObjId,
      salaryPeriod: period,
    };
    if (branchFilter) recordFilter.branchId = { $in: branchFilter };
    if (status && status !== "ALL") recordFilter.status = status;

    const empFilter: Record<string, unknown> = {
      organizationId: orgObjId,
      status: { $in: ["ACTIVE", "ON_LEAVE"] },
    };
    if (branchFilter) empFilter.branchId = { $in: branchFilter };

    const payFilter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) payFilter.branchId = { $in: branchFilter };

    const [records, employees, approvedOvertime, paymentHistory, branches] =
      await Promise.all([
        SalaryRecord.find(recordFilter).sort({ employeeName: 1 }).lean(),
        Employee.find(empFilter)
          .select("_id employeeCode fullName designation branchId basicSalaryMinor")
          .sort({ fullName: 1 })
          .lean(),
        OvertimeRequest.find({
          organizationId: orgObjId,
          status: "APPROVED",
          date: { $regex: `^${period}` },
        }).lean(),
        SalaryPayment.find(payFilter).sort({ paidAt: -1 }).limit(100).lean(),
        Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
      ]);

    const branchMap = new Map(
      branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
    );
    const overtimeByEmp = new Map<string, number>();
    for (const ot of approvedOvertime) {
      const k = ot.employeeId.toString();
      overtimeByEmp.set(k, (overtimeByEmp.get(k) || 0) + (ot.approvedHours || 0));
    }

    const totalNetMinor = records.reduce((s, r) => s + r.netPayableMinor, 0);
    const totalPaidMinor = records.reduce((s, r) => s + r.amountPaidMinor, 0);
    const totalRemainingMinor = records.reduce((s, r) => s + r.remainingMinor, 0);
    const unpaidCount = records.filter((r) => r.status !== "PAID").length;

    const recordEmpIds = new Set(records.map((r) => r.employeeId.toString()));

    return NextResponse.json({
      period,
      summary: {
        totalRecords: records.length,
        totalNetMinor,
        totalPaidMinor,
        totalRemainingMinor,
        unpaidCount,
      },
      employees: employees.map((e) => ({
        id: e._id.toString(),
        employeeCode: e.employeeCode,
        fullName: e.fullName,
        designation: e.designation,
        branchId: e.branchId.toString(),
        branchName: branchMap.get(e.branchId.toString()) ?? "Branch",
        basicSalaryMinor: e.basicSalaryMinor,
        approvedOvertimeHours: overtimeByEmp.get(e._id.toString()) || 0,
        hasRecordForPeriod: recordEmpIds.has(e._id.toString()),
      })),
      records: records.map((r) => ({
        id: r._id.toString(),
        employeeId: r.employeeId.toString(),
        employeeName: r.employeeName,
        employeeCode: r.employeeCode,
        designation: r.designation,
        branchId: r.branchId.toString(),
        branchName: branchMap.get(r.branchId.toString()) ?? "Branch",
        salaryPeriod: r.salaryPeriod,
        basicSalaryMinor: r.basicSalaryMinor,
        allowancesMinor: r.allowancesMinor,
        overtimeAmountMinor: r.overtimeAmountMinor,
        approvedOvertimeHours: overtimeByEmp.get(r.employeeId.toString()) || 0,
        deductionsMinor: r.deductionsMinor,
        netPayableMinor: r.netPayableMinor,
        amountPaidMinor: r.amountPaidMinor,
        remainingMinor: r.remainingMinor,
        status: r.status,
        notes: r.notes,
        createdAt: r.createdAt.toISOString(),
      })),
      paymentHistory: paymentHistory.map((p) => ({
        id: p._id.toString(),
        receiptNumber: p.receiptNumber,
        salaryRecordId: p.salaryRecordId.toString(),
        employeeName: p.employeeName,
        salaryPeriod: p.salaryPeriod,
        branchName: branchMap.get(p.branchId.toString()) ?? "Branch",
        amountMinor: p.amountMinor,
        paymentMethod: p.paymentMethod,
        paymentReference: p.paymentReference,
        paidAt: p.paidAt.toISOString(),
        recordedByName: p.recordedByName,
        notes: p.notes,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireOrgAdminWithModule("salary_payments");
    await connectDB();

    const body = await request.json();
    const parsed = salaryRecordUpsertSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid salary record.",
        "VALIDATION_ERROR"
      );
    }

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    if (!Types.ObjectId.isValid(parsed.data.employeeId)) {
      throw new HttpError(400, "Invalid employee ID.", "INVALID_EMPLOYEE");
    }

    const employee = await Employee.findOne({
      _id: new Types.ObjectId(parsed.data.employeeId),
      organizationId: orgObjId,
    }).lean();
    if (!employee) {
      throw new HttpError(404, "Employee not found.", "NOT_FOUND");
    }

    const basicMinor =
      parsed.data.basicSalary !== undefined
        ? toMinor(parsed.data.basicSalary)
        : employee.basicSalaryMinor;
    const allowancesMinor = toMinor(parsed.data.allowances);
    const overtimeAmountMinor = toMinor(parsed.data.overtimeAmount);
    const deductionsMinor = toMinor(parsed.data.deductions);
    const netPayableMinor = Math.max(
      0,
      basicMinor + allowancesMinor + overtimeAmountMinor - deductionsMinor
    );

    const existing = await SalaryRecord.findOne({
      organizationId: orgObjId,
      employeeId: employee._id,
      salaryPeriod: parsed.data.salaryPeriod,
    });

    if (existing) {
      if (existing.amountPaidMinor > netPayableMinor) {
        throw new HttpError(
          400,
          `Net payable cannot be reduced below already paid amount (${(
            existing.amountPaidMinor / 100
          ).toLocaleString()} ${ctx.organization.currency}).`,
          "BELOW_PAID_AMOUNT"
        );
      }
      existing.basicSalaryMinor = basicMinor;
      existing.allowancesMinor = allowancesMinor;
      existing.overtimeAmountMinor = overtimeAmountMinor;
      existing.deductionsMinor = deductionsMinor;
      existing.netPayableMinor = netPayableMinor;
      existing.remainingMinor = netPayableMinor - existing.amountPaidMinor;
      existing.status =
        existing.remainingMinor === 0
          ? "PAID"
          : existing.amountPaidMinor > 0
            ? "PARTIALLY_PAID"
            : "PENDING";
      existing.notes = parsed.data.notes;
      await existing.save();

      return NextResponse.json({
        record: { id: existing._id.toString(), status: existing.status },
        updated: true,
      });
    }

    const created = await SalaryRecord.create({
      organizationId: orgObjId,
      branchId: employee.branchId,
      employeeId: employee._id,
      employeeName: employee.fullName,
      employeeCode: employee.employeeCode,
      designation: employee.designation,
      salaryPeriod: parsed.data.salaryPeriod,
      basicSalaryMinor: basicMinor,
      allowancesMinor,
      overtimeAmountMinor,
      deductionsMinor,
      netPayableMinor,
      amountPaidMinor: 0,
      remainingMinor: netPayableMinor,
      status: netPayableMinor === 0 ? "PAID" : "PENDING",
      notes: parsed.data.notes,
      createdBy: new Types.ObjectId(ctx.user.id),
    });

    if (netPayableMinor > 0) {
      await emitFinancialEvent({
        organizationId: ctx.organizationId,
        branchId: employee.branchId.toString(),
        eventRef: `SALARY_ACCRUAL:${created._id.toString()}`,
        eventType: "SALARY_ACCRUAL",
        sourceModule: "salary_payments",
        sourceRecordId: created._id.toString(),
        sourceReference: `${employee.employeeCode}-${parsed.data.salaryPeriod}`,
        amountMinor: netPayableMinor,
        currency: ctx.organization.currency,
        accountHint: "Salaries Expense / Salaries Payable",
        recordedBy: ctx.user.id,
        recordedByName: ctx.user.name,
        notes: `Finalized ${parsed.data.salaryPeriod} payroll for ${employee.fullName}`,
      });
    }

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: employee.branchId.toString(),
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "SALARY_RECORD_CREATED",
      entityType: "SalaryRecord",
      entityId: created._id.toString(),
      summary: `Generated ${parsed.data.salaryPeriod} salary record for ${employee.fullName} (Net ${(
        netPayableMinor / 100
      ).toLocaleString()} ${ctx.organization.currency}).`,
    });

    return NextResponse.json(
      { record: { id: created._id.toString(), status: created.status }, updated: false },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
