import { Types } from "mongoose";
import {
  Attendance,
  Branch,
  BranchStock,
  Customer,
  CustomerCreditEntry,
  Employee,
  Expense,
  InstallmentPayment,
  InstallmentPlan,
  Order,
  Product,
  PurchaseReceipt,
  SalaryRecord,
  StockMovement,
} from "@/models";
import { getFinancialStatementsData } from "@/services/finance.service";
import { formatOrgDateYYYYMMDD } from "@/services/hr.service";

export type ReportDatePreset =
  | "TODAY"
  | "YESTERDAY"
  | "LAST_7_DAYS"
  | "LAST_30_DAYS"
  | "THIS_MONTH"
  | "LAST_MONTH"
  | "THIS_YEAR"
  | "CUSTOM";

export type ReportGranularity = "HOURLY" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

export function resolveReportDateRange(
  preset: ReportDatePreset,
  customStart?: string | null,
  customEnd?: string | null
): { start: Date; end: Date; prevStart: Date; prevEnd: Date; label: string } {
  const now = new Date();
  let start = new Date(now);
  let end = new Date(now);
  end.setHours(23, 59, 59, 999);
  let label = "Last 30 Days";

  switch (preset) {
    case "TODAY":
      start.setHours(0, 0, 0, 0);
      label = "Today";
      break;
    case "YESTERDAY":
      start.setDate(start.getDate() - 1);
      start.setHours(0, 0, 0, 0);
      end = new Date(start);
      end.setHours(23, 59, 59, 999);
      label = "Yesterday";
      break;
    case "LAST_7_DAYS":
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      label = "Last 7 Days";
      break;
    case "THIS_MONTH":
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      label = "This Month";
      break;
    case "LAST_MONTH":
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      label = "Last Month";
      break;
    case "THIS_YEAR":
      start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      label = "This Year";
      break;
    case "CUSTOM":
      start = customStart ? new Date(customStart) : new Date(now.getTime() - 29 * 86400000);
      start.setHours(0, 0, 0, 0);
      end = customEnd ? new Date(customEnd) : new Date(now);
      end.setHours(23, 59, 59, 999);
      label = `${start.toISOString().slice(0, 10)} to ${end.toISOString().slice(0, 10)}`;
      break;
    case "LAST_30_DAYS":
    default:
      start.setDate(start.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      label = "Last 30 Days";
      break;
  }

  const durationMs = Math.max(86400000, end.getTime() - start.getTime() + 1);
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(prevEnd.getTime() - durationMs + 1);

  return { start, end, prevStart, prevEnd, label };
}

/**
 * Safe period comparison: returns null when prior period is 0 so we never
 * display misleading "+Infinity%" or fake growth metrics.
 */
export function computeSafeDeltaPercent(
  current: number,
  previous: number
): number | null {
  if (!previous || previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function dateBucketFormat(granularity: ReportGranularity): string {
  switch (granularity) {
    case "HOURLY":
      return "%Y-%m-%d %H:00";
    case "MONTHLY":
      return "%Y-%m";
    case "YEARLY":
      return "%Y";
    case "WEEKLY":
      return "%Y-W%V";
    case "DAILY":
    default:
      return "%Y-%m-%d";
  }
}

export async function getSalesReportData(params: {
  organizationId: string;
  branchIdsFilter: Types.ObjectId[] | null;
  start: Date;
  end: Date;
  prevStart: Date;
  prevEnd: Date;
  granularity: ReportGranularity;
  timezone: string;
  paymentMethod?: string | null;
}) {
  const orgObjId = new Types.ObjectId(params.organizationId);
  const baseMatch: Record<string, unknown> = { organizationId: orgObjId };
  if (params.branchIdsFilter) baseMatch.branchId = { $in: params.branchIdsFilter };
  if (params.paymentMethod && params.paymentMethod !== "ALL") {
    baseMatch.paymentMethod = params.paymentMethod;
  }

  const completedMatch = {
    ...baseMatch,
    status: "COMPLETED",
    createdAt: { $gte: params.start, $lte: params.end },
  };
  const refundedMatch = {
    ...baseMatch,
    status: "REFUNDED",
    createdAt: { $gte: params.start, $lte: params.end },
  };
  const prevMatch = {
    ...baseMatch,
    status: "COMPLETED",
    createdAt: { $gte: params.prevStart, $lte: params.prevEnd },
  };

  const fmt = dateBucketFormat(params.granularity);

  const [
    summaryAgg,
    refundAgg,
    prevAgg,
    trendAgg,
    byBranchAgg,
    byPaymentAgg,
    byEmployeeAgg,
    byProductAgg,
    byCategoryAgg,
    branches,
  ] = await Promise.all([
    Order.aggregate([
      { $match: completedMatch },
      {
        $group: {
          _id: null,
          grossSalesMinor: { $sum: "$subtotalMinor" },
          netSalesMinor: { $sum: "$totalMinor" },
          discountsMinor: { $sum: "$discountAmountMinor" },
          ordersCount: { $sum: 1 },
          itemsCount: { $sum: "$itemCount" },
        },
      },
    ]),
    Order.aggregate([
      { $match: refundedMatch },
      {
        $group: {
          _id: null,
          refundedMinor: { $sum: "$totalMinor" },
          refundedCount: { $sum: 1 },
        },
      },
    ]),
    Order.aggregate([
      { $match: prevMatch },
      {
        $group: {
          _id: null,
          netSalesMinor: { $sum: "$totalMinor" },
          ordersCount: { $sum: 1 },
        },
      },
    ]),
    Order.aggregate([
      { $match: completedMatch },
      {
        $group: {
          _id: {
            $dateToString: {
              format: fmt,
              date: "$createdAt",
              timezone: params.timezone || "Asia/Karachi",
            },
          },
          salesMinor: { $sum: "$totalMinor" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      { $match: completedMatch },
      {
        $group: {
          _id: "$branchId",
          salesMinor: { $sum: "$totalMinor" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { salesMinor: -1 } },
    ]),
    Order.aggregate([
      { $match: completedMatch },
      {
        $group: {
          _id: "$paymentMethod",
          salesMinor: { $sum: "$totalMinor" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { salesMinor: -1 } },
    ]),
    Order.aggregate([
      { $match: completedMatch },
      {
        $group: {
          _id: "$cashierName",
          salesMinor: { $sum: "$totalMinor" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { salesMinor: -1 } },
      { $limit: 15 },
    ]),
    Order.aggregate([
      { $match: completedMatch },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productName",
          quantity: { $sum: "$items.quantity" },
          revenueMinor: { $sum: "$items.lineTotalMinor" },
        },
      },
      { $sort: { revenueMinor: -1 } },
      { $limit: 15 },
    ]),
    Order.aggregate([
      { $match: completedMatch },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.categoryName",
          quantity: { $sum: "$items.quantity" },
          revenueMinor: { $sum: "$items.lineTotalMinor" },
        },
      },
      { $sort: { revenueMinor: -1 } },
    ]),
    Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
  ]);

  const branchMap = new Map(
    branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
  );
  const s = summaryAgg[0] ?? {
    grossSalesMinor: 0,
    netSalesMinor: 0,
    discountsMinor: 0,
    ordersCount: 0,
    itemsCount: 0,
  };
  const r = refundAgg[0] ?? { refundedMinor: 0, refundedCount: 0 };
  const p = prevAgg[0] ?? { netSalesMinor: 0, ordersCount: 0 };

  return {
    summary: {
      grossSalesMinor: s.grossSalesMinor,
      netSalesMinor: s.netSalesMinor,
      discountsMinor: s.discountsMinor,
      refundedMinor: r.refundedMinor,
      refundedCount: r.refundedCount,
      ordersCount: s.ordersCount,
      averageOrderValueMinor:
        s.ordersCount > 0 ? Math.round(s.netSalesMinor / s.ordersCount) : 0,
      salesDeltaPercent: computeSafeDeltaPercent(s.netSalesMinor, p.netSalesMinor),
      ordersDeltaPercent: computeSafeDeltaPercent(s.ordersCount, p.ordersCount),
    },
    trend: trendAgg.map((t) => ({
      bucket: t._id as string,
      sales: Number((t.salesMinor / 100).toFixed(2)),
      salesMinor: t.salesMinor as number,
      orders: t.orders as number,
    })),
    byBranch: byBranchAgg.map((b) => ({
      branchName: branchMap.get(b._id.toString()) ?? "Branch",
      salesMinor: b.salesMinor as number,
      sales: Number((b.salesMinor / 100).toFixed(2)),
      orders: b.orders as number,
    })),
    byPayment: byPaymentAgg.map((pm) => ({
      method: pm._id as string,
      salesMinor: pm.salesMinor as number,
      sales: Number((pm.salesMinor / 100).toFixed(2)),
      orders: pm.orders as number,
    })),
    byEmployee: byEmployeeAgg.map((e) => ({
      employeeName: (e._id as string) || "Staff",
      salesMinor: e.salesMinor as number,
      orders: e.orders as number,
    })),
    byProduct: byProductAgg.map((pr) => ({
      productName: pr._id as string,
      quantity: pr.quantity as number,
      revenueMinor: pr.revenueMinor as number,
    })),
    byCategory: byCategoryAgg.map((c) => ({
      categoryName: (c._id as string) || "Uncategorized",
      quantity: c.quantity as number,
      revenueMinor: c.revenueMinor as number,
      revenue: Number((c.revenueMinor / 100).toFixed(2)),
    })),
  };
}

export async function getInventoryReportData(params: {
  organizationId: string;
  branchIdsFilter: Types.ObjectId[] | null;
  start: Date;
  end: Date;
}) {
  const orgObjId = new Types.ObjectId(params.organizationId);
  const branchMatch = params.branchIdsFilter
    ? { branchId: { $in: params.branchIdsFilter } }
    : {};

  const [stocks, products, branches, movementsAgg, purchasesAgg, soldQtyAgg] =
    await Promise.all([
      BranchStock.find({ organizationId: orgObjId, ...branchMatch }).lean(),
      Product.find({ organizationId: orgObjId })
        .select("_id name sku purchasePriceMinor salePriceMinor hasVariations variations status")
        .lean(),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
      StockMovement.aggregate([
        {
          $match: {
            organizationId: orgObjId,
            ...branchMatch,
            createdAt: { $gte: params.start, $lte: params.end },
          },
        },
        {
          $group: {
            _id: "$movementType",
            count: { $sum: 1 },
            netQuantity: { $sum: "$quantity" },
          },
        },
      ]),
      PurchaseReceipt.aggregate([
        {
          $match: {
            organizationId: orgObjId,
            ...branchMatch,
            status: "CONFIRMED",
            receiptDate: { $gte: params.start, $lte: params.end },
          },
        },
        {
          $group: {
            _id: "$vendorName",
            receipts: { $sum: 1 },
            totalMinor: { $sum: "$totalAmountMinor" },
            paidMinor: { $sum: "$paidAmountMinor" },
          },
        },
        { $sort: { totalMinor: -1 } },
      ]),
      Order.aggregate([
        {
          $match: {
            organizationId: orgObjId,
            ...branchMatch,
            status: "COMPLETED",
            createdAt: { $gte: params.start, $lte: params.end },
          },
        },
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.productId",
            productName: { $first: "$items.productName" },
            soldQty: { $sum: "$items.quantity" },
          },
        },
        { $sort: { soldQty: -1 } },
      ]),
    ]);

  const prodMap = new Map(products.map((p) => [p._id.toString(), p]));
  const branchMap = new Map(
    branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
  );

  let totalUnits = 0;
  let purchaseValuationMinor = 0;
  let retailValuationMinor = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  const branchValMap = new Map<string, { branchName: string; units: number; valuationMinor: number }>();
  const stockRows: Array<{
    productName: string;
    sku: string;
    branchName: string;
    quantity: number;
    minStockLevel: number;
    valuationMinor: number;
    status: "OK" | "LOW" | "OUT";
  }> = [];

  for (const s of stocks) {
    const p = prodMap.get(s.productId.toString());
    if (!p) continue;
    const v = s.variationId
      ? p.variations.find((x) => x._id.toString() === s.variationId?.toString())
      : null;
    const cost = v ? v.purchasePriceMinor : p.purchasePriceMinor;
    const sale = v ? v.salePriceMinor : p.salePriceMinor;
    const val = s.quantity * cost;

    totalUnits += s.quantity;
    purchaseValuationMinor += val;
    retailValuationMinor += s.quantity * sale;
    if (s.quantity <= 0) outOfStockCount += 1;
    else if (s.quantity <= s.minStockLevel) lowStockCount += 1;

    const bKey = s.branchId.toString();
    const bName = branchMap.get(bKey) ?? "Branch";
    const cur = branchValMap.get(bKey) ?? {
      branchName: bName,
      units: 0,
      valuationMinor: 0,
    };
    cur.units += s.quantity;
    cur.valuationMinor += val;
    branchValMap.set(bKey, cur);

    stockRows.push({
      productName: v ? `${p.name} (${v.name})` : p.name,
      sku: v ? v.sku : p.sku,
      branchName: bName,
      quantity: s.quantity,
      minStockLevel: s.minStockLevel,
      valuationMinor: val,
      status:
        s.quantity <= 0
          ? "OUT"
          : s.quantity <= s.minStockLevel
            ? "LOW"
            : "OK",
    });
  }

  const soldMap = new Map(
    soldQtyAgg.map((x: { _id: Types.ObjectId; soldQty: number }) => [
      x._id.toString(),
      x.soldQty,
    ])
  );
  const fastMoving = soldQtyAgg.slice(0, 8).map((x) => ({
    productName: x.productName as string,
    soldQty: x.soldQty as number,
  }));
  const slowMoving = products
    .filter((p) => p.status === "ACTIVE")
    .map((p) => ({
      productName: p.name,
      soldQty: soldMap.get(p._id.toString()) ?? 0,
    }))
    .sort((a, b) => a.soldQty - b.soldQty)
    .slice(0, 8);

  return {
    summary: {
      totalUnits,
      purchaseValuationMinor,
      retailValuationMinor,
      lowStockCount,
      outOfStockCount,
      adjustmentsCount:
        movementsAgg.find((m) => m._id === "STOCK_ADJUSTMENT")?.count ?? 0,
    },
    branchValuation: Array.from(branchValMap.values()),
    lowAndOutStock: stockRows
      .filter((r) => r.status !== "OK")
      .sort((a, b) => a.quantity - b.quantity)
      .slice(0, 25),
    movementsByType: movementsAgg.map((m) => ({
      type: m._id as string,
      count: m.count as number,
      netQuantity: m.netQuantity as number,
    })),
    vendorPurchases: purchasesAgg.map((v) => ({
      vendorName: v._id as string,
      receipts: v.receipts as number,
      totalMinor: v.totalMinor as number,
      paidMinor: v.paidMinor as number,
    })),
    fastMoving,
    slowMoving,
  };
}

export async function getCustomerReportData(params: {
  organizationId: string;
  branchIdsFilter: Types.ObjectId[] | null;
  start: Date;
  end: Date;
}) {
  const orgObjId = new Types.ObjectId(params.organizationId);
  const branchMatch = params.branchIdsFilter
    ? { branchId: { $in: params.branchIdsFilter } }
    : {};

  const [customers, repaymentsAgg, overdueSales, plans, emiCollectionsAgg] =
    await Promise.all([
      Customer.find({ organizationId: orgObjId })
        .sort({ totalPurchasesMinor: -1 })
        .lean(),
      CustomerCreditEntry.aggregate([
        {
          $match: {
            organizationId: orgObjId,
            ...branchMatch,
            transactionType: "REPAYMENT",
            createdAt: { $gte: params.start, $lte: params.end },
          },
        },
        {
          $group: {
            _id: null,
            repaidMinor: { $sum: "$creditMinor" },
            count: { $sum: 1 },
          },
        },
      ]),
      CustomerCreditEntry.find({
        organizationId: orgObjId,
        transactionType: "CREDIT_SALE",
        dueDate: { $ne: null },
      })
        .select("customerId debitMinor dueDate")
        .lean(),
      InstallmentPlan.find({ organizationId: orgObjId, ...branchMatch }).lean(),
      InstallmentPayment.aggregate([
        {
          $match: {
            organizationId: orgObjId,
            ...branchMatch,
            paidAt: { $gte: params.start, $lte: params.end },
          },
        },
        {
          $group: {
            _id: null,
            collectedMinor: { $sum: "$amountMinor" },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

  const now = new Date();
  let aging0to30 = 0;
  let aging31to60 = 0;
  let aging60Plus = 0;
  const custBalMap = new Map(
    customers.map((c) => [c._id.toString(), c.outstandingBalanceMinor])
  );
  for (const e of overdueSales) {
    const bal = custBalMap.get(e.customerId.toString()) ?? 0;
    if (bal <= 0 || !e.dueDate) continue;
    const daysPast = Math.floor(
      (now.getTime() - new Date(e.dueDate).getTime()) / 86400000
    );
    const amt = Math.min(bal, e.debitMinor);
    if (daysPast <= 30) aging0to30 += amt;
    else if (daysPast <= 60) aging31to60 += amt;
    else aging60Plus += amt;
  }

  let upcomingInstallmentsCount = 0;
  let overdueInstallmentsCount = 0;
  const in14Days = new Date(now.getTime() + 14 * 86400000);
  for (const p of plans) {
    if (p.outstandingMinor <= 0) continue;
    for (const s of p.schedule) {
      if (s.remainingMinor <= 0) continue;
      const due = new Date(s.dueDate);
      if (due < now) overdueInstallmentsCount += 1;
      else if (due <= in14Days) upcomingInstallmentsCount += 1;
    }
  }

  return {
    summary: {
      totalCustomers: customers.length,
      totalOutstandingCreditMinor: customers.reduce(
        (s, c) => s + c.outstandingBalanceMinor,
        0
      ),
      periodCreditRepaymentsMinor: repaymentsAgg[0]?.repaidMinor ?? 0,
      periodEmiCollectionsMinor: emiCollectionsAgg[0]?.collectedMinor ?? 0,
      activeInstallmentPlans: plans.filter((p) => p.outstandingMinor > 0).length,
      upcomingInstallmentsCount,
      overdueInstallmentsCount,
    },
    creditAging: [
      { bucket: "Current / 0–30 Days", amountMinor: aging0to30 },
      { bucket: "31–60 Days", amountMinor: aging31to60 },
      { bucket: "60+ Days Overdue", amountMinor: aging60Plus },
    ],
    topCustomers: customers.slice(0, 12).map((c) => ({
      id: c._id.toString(),
      customerCode: c.customerCode,
      fullName: c.fullName,
      totalPurchasesMinor: c.totalPurchasesMinor,
      outstandingBalanceMinor: c.outstandingBalanceMinor,
    })),
  };
}

export async function getHrReportData(params: {
  organizationId: string;
  branchIdsFilter: Types.ObjectId[] | null;
  start: Date;
  end: Date;
  timezone: string;
}) {
  const orgObjId = new Types.ObjectId(params.organizationId);
  const branchMatch = params.branchIdsFilter
    ? { branchId: { $in: params.branchIdsFilter } }
    : {};
  const startStr = formatOrgDateYYYYMMDD(params.start, params.timezone);
  const endStr = formatOrgDateYYYYMMDD(params.end, params.timezone);

  const [employeesCount, attAgg, attByBranchAgg, payrollAgg, branches] =
    await Promise.all([
      Employee.countDocuments({
        organizationId: orgObjId,
        ...branchMatch,
        status: "ACTIVE",
      }),
      Attendance.aggregate([
        {
          $match: {
            organizationId: orgObjId,
            ...branchMatch,
            attendanceDate: { $gte: startStr, $lte: endStr },
          },
        },
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            workingMinutes: { $sum: "$totalWorkingMinutes" },
          },
        },
      ]),
      Attendance.aggregate([
        {
          $match: {
            organizationId: orgObjId,
            ...branchMatch,
            attendanceDate: { $gte: startStr, $lte: endStr },
          },
        },
        {
          $group: {
            _id: "$branchId",
            totalPunches: { $sum: 1 },
            lateCount: {
              $sum: { $cond: [{ $eq: ["$status", "LATE"] }, 1, 0] },
            },
          },
        },
      ]),
      SalaryRecord.aggregate([
        {
          $match: {
            organizationId: orgObjId,
            ...branchMatch,
          },
        },
        {
          $group: {
            _id: null,
            totalNetMinor: { $sum: "$netPayableMinor" },
            totalPaidMinor: { $sum: "$amountPaidMinor" },
            totalUnpaidMinor: { $sum: "$remainingMinor" },
            recordsCount: { $sum: 1 },
          },
        },
      ]),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
    ]);

  const branchMap = new Map(
    branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
  );
  const statusMap = new Map(attAgg.map((a) => [a._id as string, a.count as number]));
  const pay = payrollAgg[0] ?? {
    totalNetMinor: 0,
    totalPaidMinor: 0,
    totalUnpaidMinor: 0,
    recordsCount: 0,
  };

  return {
    summary: {
      activeEmployees: employeesCount,
      presentPunches: statusMap.get("PRESENT") ?? 0,
      lateArrivals: statusMap.get("LATE") ?? 0,
      absentPunches: statusMap.get("ABSENT") ?? 0,
      onLeavePunches: statusMap.get("ON_LEAVE") ?? 0,
      payrollNetMinor: pay.totalNetMinor,
      payrollPaidMinor: pay.totalPaidMinor,
      payrollUnpaidMinor: pay.totalUnpaidMinor,
    },
    attendanceByStatus: attAgg.map((a) => ({
      status: a._id as string,
      count: a.count as number,
    })),
    attendanceByBranch: attByBranchAgg.map((b) => ({
      branchName: branchMap.get(b._id.toString()) ?? "Branch",
      totalPunches: b.totalPunches as number,
      lateCount: b.lateCount as number,
    })),
  };
}

export async function getExpenseReportData(params: {
  organizationId: string;
  branchIdsFilter: Types.ObjectId[] | null;
  start: Date;
  end: Date;
  timezone: string;
}) {
  const orgObjId = new Types.ObjectId(params.organizationId);
  const match: Record<string, unknown> = {
    organizationId: orgObjId,
    expenseDate: { $gte: params.start, $lte: params.end },
  };
  if (params.branchIdsFilter) match.branchId = { $in: params.branchIdsFilter };

  const [expenses, byCategoryAgg, byBranchAgg, trendAgg, branches] =
    await Promise.all([
      Expense.find(match)
        .select("amountMinor paidAmountMinor remainingAmountMinor approvalStatus paymentStatus")
        .lean(),
      Expense.aggregate([
        { $match: { ...match, approvalStatus: { $ne: "REJECTED" } } },
        {
          $group: {
            _id: "$categoryName",
            amountMinor: { $sum: "$amountMinor" },
            count: { $sum: 1 },
          },
        },
        { $sort: { amountMinor: -1 } },
      ]),
      Expense.aggregate([
        { $match: { ...match, approvalStatus: { $ne: "REJECTED" } } },
        {
          $group: {
            _id: "$branchId",
            amountMinor: { $sum: "$amountMinor" },
            count: { $sum: 1 },
          },
        },
        { $sort: { amountMinor: -1 } },
      ]),
      Expense.aggregate([
        { $match: { ...match, approvalStatus: { $ne: "REJECTED" } } },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m-%d",
                date: "$expenseDate",
                timezone: params.timezone || "Asia/Karachi",
              },
            },
            amountMinor: { $sum: "$amountMinor" },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
    ]);

  const branchMap = new Map(
    branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
  );

  let pendingMinor = 0;
  let approvedMinor = 0;
  let paidMinor = 0;
  let unpaidApprovedMinor = 0;
  for (const e of expenses) {
    if (e.approvalStatus === "PENDING") pendingMinor += e.amountMinor;
    if (e.approvalStatus === "APPROVED") {
      approvedMinor += e.amountMinor;
      paidMinor += e.paidAmountMinor;
      unpaidApprovedMinor += e.remainingAmountMinor;
    }
  }

  return {
    summary: {
      pendingMinor,
      approvedMinor,
      paidMinor,
      unpaidApprovedMinor,
      claimsCount: expenses.length,
    },
    byCategory: byCategoryAgg.map((c) => ({
      categoryName: c._id as string,
      amountMinor: c.amountMinor as number,
      amount: Number((c.amountMinor / 100).toFixed(2)),
      count: c.count as number,
    })),
    byBranch: byBranchAgg.map((b) => ({
      branchName: branchMap.get(b._id.toString()) ?? "Branch",
      amountMinor: b.amountMinor as number,
      count: b.count as number,
    })),
    trend: trendAgg.map((t) => ({
      date: t._id as string,
      amount: Number((t.amountMinor / 100).toFixed(2)),
      amountMinor: t.amountMinor as number,
    })),
  };
}

export async function getFinanceReportBundle(params: {
  organizationId: string;
  branchIdsFilter: Types.ObjectId[] | null;
  start: Date;
  end: Date;
}) {
  return getFinancialStatementsData(params.organizationId, {
    branchIdsFilter: params.branchIdsFilter,
    startDate: params.start,
    endDate: params.end,
  });
}
