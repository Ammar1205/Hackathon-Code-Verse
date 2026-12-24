import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  requireModuleAccess,
  resolveAuthorizedBranchFilter,
} from "@/lib/tenant";
import { Branch, InstallmentPayment, InstallmentPlan } from "@/models";
import { computeEffectivePlanStatus } from "@/services/customer.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireModuleAccess("installments", "canView");
    await connectDB();

    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get("status") || "ALL";
    const search = searchParams.get("search")?.trim();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );

    const filter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) filter.branchId = { $in: branchFilter };
    if (search) {
      filter.$or = [
        { planNumber: { $regex: search, $options: "i" } },
        { customerName: { $regex: search, $options: "i" } },
        { productSummary: { $regex: search, $options: "i" } },
      ];
    }

    const [plans, recentPayments, branches] = await Promise.all([
      InstallmentPlan.find(filter).sort({ createdAt: -1 }).limit(120).lean(),
      InstallmentPayment.find({
        organizationId: orgObjId,
        ...(branchFilter ? { branchId: { $in: branchFilter } } : {}),
      })
        .sort({ paidAt: -1 })
        .limit(40)
        .lean(),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
    ]);

    const branchMap = new Map(
      branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
    );

    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const in30Days = new Date(now.getTime() + 30 * 86400000);

    let activeCount = 0;
    let completedCount = 0;
    let overduePlansCount = 0;
    let totalOutstandingMinor = 0;
    let upcomingDueMinor = 0;
    let upcomingCount = 0;
    let overdueAmountMinor = 0;

    const mapped = plans.map((p) => {
      const effectiveStatus = computeEffectivePlanStatus(p);
      if (effectiveStatus === "COMPLETED") completedCount += 1;
      else if (effectiveStatus === "OVERDUE") {
        overduePlansCount += 1;
        activeCount += 1;
      } else if (effectiveStatus === "ACTIVE") {
        activeCount += 1;
      }
      totalOutstandingMinor += p.outstandingMinor;

      const schedule = p.schedule.map((s) => {
        const due = new Date(s.dueDate);
        const isOverdue = s.remainingMinor > 0 && due < now;
        if (isOverdue) overdueAmountMinor += s.remainingMinor;
        else if (s.remainingMinor > 0 && due <= in30Days) {
          upcomingDueMinor += s.remainingMinor;
          upcomingCount += 1;
        }
        return {
          installmentNumber: s.installmentNumber,
          dueDate: due.toISOString(),
          amountDueMinor: s.amountDueMinor,
          amountPaidMinor: s.amountPaidMinor,
          remainingMinor: s.remainingMinor,
          status: isOverdue ? "OVERDUE" : s.status,
          paymentDate: s.paymentDate ? s.paymentDate.toISOString() : null,
        };
      });

      return {
        id: p._id.toString(),
        planNumber: p.planNumber,
        branchName: branchMap.get(p.branchId.toString()) ?? "Branch",
        customerId: p.customerId.toString(),
        customerName: p.customerName,
        orderNumber: p.orderNumber,
        productSummary: p.productSummary,
        totalSaleMinor: p.totalSaleMinor,
        downPaymentMinor: p.downPaymentMinor,
        remainingMinor: p.remainingMinor,
        financedMinor: p.remainingMinor,
        amountPaidMinor: p.amountPaidMinor,
        outstandingMinor: p.outstandingMinor,
        numberOfInstallments: p.numberOfInstallments,
        frequency: p.frequency,
        firstDueDate: p.firstDueDate.toISOString(),
        status: effectiveStatus,
        schedule,
        notes: p.notes,
        createdAt: p.createdAt.toISOString(),
      };
    });

    const filteredPlans =
      statusFilter === "ALL"
        ? mapped
        : mapped.filter((p) => p.status === statusFilter);

    return NextResponse.json({
      metrics: {
        activeCount,
        completedCount,
        overduePlansCount,
        totalOutstandingMinor,
        upcomingDueMinor,
        overdueAmountMinor,
      },
      summary: {
        activePlans: activeCount,
        completedPlans: completedCount,
        overduePlans: overduePlansCount,
        totalOutstandingMinor,
        upcomingCount,
      },
      plans: filteredPlans,
      recentPayments: recentPayments.map((pay) => ({
        id: pay._id.toString(),
        receiptNumber: pay.receiptNumber,
        planNumber: pay.planNumber,
        customerName: pay.customerName,
        amountMinor: pay.amountMinor,
        paymentMethod: pay.paymentMethod,
        recordedByName: pay.recordedByName,
        paidAt: pay.paidAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
