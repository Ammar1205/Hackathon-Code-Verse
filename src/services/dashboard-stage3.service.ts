import { Types } from "mongoose";
import {
  Attendance,
  AttendanceRequest,
  Customer,
  CustomerCreditEntry,
  Employee,
  Expense,
  ExpensePayment,
  InstallmentPayment,
  InstallmentPlan,
  OvertimeRequest,
  SalaryRecord,
} from "@/models";
import { formatOrgDateYYYYMMDD } from "@/services/hr.service";

export async function getStage3DashboardData(
  organizationId: string,
  branchIdsFilter: Types.ObjectId[] | null,
  timezone = "Asia/Karachi"
) {
  const orgObjId = new Types.ObjectId(organizationId);
  const branchMatch = branchIdsFilter
    ? { branchId: { $in: branchIdsFilter } }
    : {};

  const now = new Date();
  const todayStr = formatOrgDateYYYYMMDD(now, timezone);
  const currentPeriod = todayStr.slice(0, 7); // YYYY-MM
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const next30Days = new Date(now.getTime() + 30 * 86400000);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    totalCustomers,
    creditAgg,
    activePlansCount,
    upcomingInstallmentsAgg,
    creditIssuedVsRecoveredAgg,
    installmentCollectionsAgg,
    totalEmployees,
    attendanceTodayAgg,
    pendingAttReq,
    pendingOtReq,
    unpaidSalariesAgg,
    monthlyExpensesAgg,
    pendingExpenseApprovals,
    recentExpensePayments,
    expenseByCategoryAgg,
    monthlyExpenseTrendAgg,
  ] = await Promise.all([
    Customer.countDocuments({ organizationId: orgObjId }),
    Customer.aggregate([
      { $match: { organizationId: orgObjId } },
      {
        $group: {
          _id: null,
          outstandingCreditMinor: { $sum: "$outstandingBalanceMinor" },
          creditCustomers: {
            $sum: { $cond: [{ $gt: ["$outstandingBalanceMinor", 0] }, 1, 0] },
          },
        },
      },
    ]),
    InstallmentPlan.countDocuments({
      organizationId: orgObjId,
      status: { $in: ["ACTIVE", "OVERDUE"] },
      ...branchMatch,
    }),
    InstallmentPlan.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          status: { $in: ["ACTIVE", "OVERDUE"] },
          ...branchMatch,
        },
      },
      { $unwind: "$schedule" },
      {
        $match: {
          "schedule.remainingMinor": { $gt: 0 },
          "schedule.dueDate": { $lte: next30Days },
        },
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          amountMinor: { $sum: "$schedule.remainingMinor" },
        },
      },
    ]),
    CustomerCreditEntry.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          createdAt: { $gte: sixMonthsAgo },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
          issuedMinor: { $sum: "$debitMinor" },
          recoveredMinor: { $sum: "$creditMinor" },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    InstallmentPayment.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          paidAt: { $gte: sixMonthsAgo },
          ...branchMatch,
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } },
          collectedMinor: { $sum: "$amountMinor" },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Employee.countDocuments({
      organizationId: orgObjId,
      status: { $in: ["ACTIVE", "ON_LEAVE"] },
      ...branchMatch,
    }),
    Attendance.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          attendanceDate: todayStr,
          ...branchMatch,
        },
      },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    AttendanceRequest.countDocuments({
      organizationId: orgObjId,
      status: "PENDING",
      ...branchMatch,
    }),
    OvertimeRequest.countDocuments({
      organizationId: orgObjId,
      status: "PENDING",
      ...branchMatch,
    }),
    SalaryRecord.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          salaryPeriod: currentPeriod,
          remainingMinor: { $gt: 0 },
          ...branchMatch,
        },
      },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          remainingMinor: { $sum: "$remainingMinor" },
        },
      },
    ]),
    Expense.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          approvalStatus: "APPROVED",
          expenseDate: { $gte: startOfMonth },
          ...branchMatch,
        },
      },
      {
        $group: {
          _id: null,
          totalMinor: { $sum: "$amountMinor" },
          paidMinor: { $sum: "$paidAmountMinor" },
        },
      },
    ]),
    Expense.countDocuments({
      organizationId: orgObjId,
      approvalStatus: "PENDING",
      ...branchMatch,
    }),
    ExpensePayment.find({
      organizationId: orgObjId,
      ...branchMatch,
    })
      .sort({ paidAt: -1 })
      .limit(5)
      .lean(),
    Expense.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          approvalStatus: "APPROVED",
          expenseDate: { $gte: sixMonthsAgo },
          ...branchMatch,
        },
      },
      {
        $group: {
          _id: "$categoryName",
          amountMinor: { $sum: "$amountMinor" },
        },
      },
      { $sort: { amountMinor: -1 } },
      { $limit: 6 },
    ]),
    Expense.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          approvalStatus: "APPROVED",
          expenseDate: { $gte: sixMonthsAgo },
          ...branchMatch,
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m", date: "$expenseDate" } },
          amountMinor: { $sum: "$amountMinor" },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  let presentToday = 0;
  const attendanceDistribution = attendanceTodayAgg.map((row) => {
    if (row._id === "PRESENT" || row._id === "LATE" || row._id === "HALF_DAY") {
      presentToday += row.count as number;
    }
    return {
      status: String(row._id),
      count: row.count as number,
    };
  });

  const creditChart = creditIssuedVsRecoveredAgg.map((r) => ({
    month: String(r._id),
    issued: Math.round(Number(r.issuedMinor || 0)) / 100,
    recovered: Math.round(Number(r.recoveredMinor || 0)) / 100,
  }));
  const creditComparison = creditChart.reduce(
    (acc, r) => ({
      issued: Math.round((acc.issued + r.issued) * 100) / 100,
      recovered: Math.round((acc.recovered + r.recovered) * 100) / 100,
    }),
    { issued: 0, recovered: 0 }
  );
  const installmentChart = installmentCollectionsAgg.map((r) => ({
    month: String(r._id),
    collected: Math.round(Number(r.collectedMinor || 0)) / 100,
    count: Number(r.count || 0),
  }));
  const installmentCollectionsTrend = installmentChart.map((r) => ({
    date: r.month,
    label: r.month,
    amount: r.collected,
  }));
  const categoryChart = expenseByCategoryAgg.map((r) => ({
    name: String(r._id || "General"),
    amount: Math.round(Number(r.amountMinor || 0)) / 100,
  }));
  const monthlyTrendChart = monthlyExpenseTrendAgg.map((r) => ({
    month: String(r._id),
    amount: Math.round(Number(r.amountMinor || 0)) / 100,
  }));
  const upcomingCount = upcomingInstallmentsAgg[0]?.count ?? 0;
  const pendingHrCount = pendingAttReq + pendingOtReq;

  return {
    customers: {
      totalCustomers,
      creditCustomers: creditAgg[0]?.creditCustomers ?? 0,
      outstandingCreditMinor: creditAgg[0]?.outstandingCreditMinor ?? 0,
      activeInstallmentPlans: activePlansCount,
      upcomingInstallmentCount: upcomingCount,
      upcomingInstallmentsCount: upcomingCount,
      upcomingInstallmentsMinor: upcomingInstallmentsAgg[0]?.amountMinor ?? 0,
      creditComparison,
      creditChart,
      installmentCollectionsTrend,
      installmentChart,
    },
    hr: {
      totalEmployees,
      presentToday,
      pendingAttendanceRequests: pendingHrCount,
      pendingRequests: pendingHrCount,
      unpaidSalariesCount: unpaidSalariesAgg[0]?.count ?? 0,
      unpaidSalariesMinor: unpaidSalariesAgg[0]?.remainingMinor ?? 0,
      attendanceDistribution,
    },
    expenses: {
      monthlyExpensesMinor: monthlyExpensesAgg[0]?.totalMinor ?? 0,
      monthlyPaidMinor: monthlyExpensesAgg[0]?.paidMinor ?? 0,
      pendingApprovalsCount: pendingExpenseApprovals,
      pendingApprovals: pendingExpenseApprovals,
      recentPayments: recentExpensePayments.map((p) => ({
        id: p._id.toString(),
        receiptNumber: p.receiptNumber,
        expenseTitle: p.expenseTitle,
        amountMinor: p.amountMinor,
        paymentMethod: p.paymentMethod,
        paidAt: p.paidAt.toISOString(),
      })),
      categoryDistribution: categoryChart,
      categoryChart,
      monthlyTrend: monthlyTrendChart,
      monthlyTrendChart,
    },
  };
}
