import { Types } from "mongoose";
import {
  AuditLog,
  Branch,
  BranchStock,
  BusinessAccessRequest,
  CustomerOrderRequest,
  Department,
  InventoryRequest,
  Order,
  OrderDraft,
  Organization,
  OrganizationModule,
  Product,
  Shift,
  Table,
  User,
} from "@/models";
import {
  BUSINESS_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  type BusinessType,
  type PaymentMethod,
} from "@/types";
import { getStage3DashboardData } from "@/services/dashboard-stage3.service";
import { getFinancialStatementsData } from "@/services/finance.service";

export async function getSuperAdminOverviewData() {
  const [
    totalOrganizations,
    activeOrganizations,
    totalBranches,
    totalUsers,
    pendingAccessRequests,
    byTypeAgg,
    moduleDistAgg,
    recentOrganizations,
    recentActivity,
  ] = await Promise.all([
    Organization.countDocuments({}),
    Organization.countDocuments({ status: "ACTIVE" }),
    Branch.countDocuments({}),
    User.countDocuments({}),
    BusinessAccessRequest.countDocuments({ status: "PENDING" }),
    Organization.aggregate([
      { $group: { _id: "$businessType", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    OrganizationModule.aggregate([
      { $match: { enabled: true } },
      { $group: { _id: "$moduleId", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 12 },
    ]),
    Organization.find({}).sort({ createdAt: -1 }).limit(6).lean(),
    AuditLog.find({}).sort({ createdAt: -1 }).limit(10).lean(),
  ]);

  const orgIds = recentOrganizations.map((o) => o._id);
  const [branchCounts, moduleCounts, userCounts] = await Promise.all([
    Branch.aggregate([
      { $match: { organizationId: { $in: orgIds } } },
      { $group: { _id: "$organizationId", count: { $sum: 1 } } },
    ]),
    OrganizationModule.aggregate([
      { $match: { organizationId: { $in: orgIds }, enabled: true } },
      { $group: { _id: "$organizationId", count: { $sum: 1 } } },
    ]),
    User.aggregate([
      { $match: { organizationId: { $in: orgIds } } },
      { $group: { _id: "$organizationId", count: { $sum: 1 } } },
    ]),
  ]);

  const branchMap = new Map(branchCounts.map((b) => [b._id.toString(), b.count]));
  const moduleMap = new Map(moduleCounts.map((m) => [m._id.toString(), m.count]));
  const userMap = new Map(userCounts.map((u) => [u._id.toString(), u.count]));

  const distribution = byTypeAgg.map((row) => ({
    businessType: row._id as BusinessType,
    label: BUSINESS_TYPE_LABELS[row._id as BusinessType] || String(row._id),
    count: row.count as number,
  }));

  return {
    metrics: {
      totalOrganizations,
      activeOrganizations,
      inactiveOrganizations: totalOrganizations - activeOrganizations,
      totalBranches,
      totalUsers,
      pendingAccessRequests,
    },
    distribution,
    moduleDistribution: moduleDistAgg.map((m) => ({
      moduleId: String(m._id),
      count: m.count as number,
    })),
    recentOrganizations: recentOrganizations.map((org) => ({
      id: org._id.toString(),
      name: org.name,
      slug: org.slug,
      businessType: org.businessType,
      ownerName: org.ownerName,
      status: org.status,
      isDemo: org.isDemo,
      logoUrl: org.logoUrl,
      branchesCount: branchMap.get(org._id.toString()) ?? 0,
      modulesCount: moduleMap.get(org._id.toString()) ?? 0,
      usersCount: userMap.get(org._id.toString()) ?? 0,
      createdAt: org.createdAt.toISOString(),
    })),
    recentActivity: recentActivity.map((log) => ({
      id: log._id.toString(),
      action: log.action,
      entityType: log.entityType,
      actorName: log.actorName,
      actorRole: log.actorRole,
      summary: log.summary,
      createdAt: log.createdAt.toISOString(),
    })),
  };
}

export async function getWorkspaceOverviewData(
  organizationId: string,
  branchIdsFilter: Types.ObjectId[] | null,
  options?: { includeFinance?: boolean }
) {
  const orgObjId = new Types.ObjectId(organizationId);
  const branchMatch = branchIdsFilter ? { branchId: { $in: branchIdsFilter } } : {};

  const deptFilter: Record<string, unknown> = { organizationId: orgObjId };
  if (branchIdsFilter) {
    deptFilter.$or = [{ branchId: { $in: branchIdsFilter } }, { branchId: null }];
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const sevenDaysAgo = new Date(startOfToday);
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

  const [
    branchesCount,
    activeBranchesCount,
    departmentsCount,
    teamMembersCount,
    activeTeamCount,
    productsCount,
    totalOrdersCount,
    recentActivity,
    activeShifts,
    todayOrdersAgg,
    salesTrendAgg,
    salesByCategoryAgg,
    paymentDistAgg,
    topProductsAgg,
    recentOrders,
    lowStockDocs,
    pendingInventoryRequestsCount,
    activeDraftsCount,
    pendingQrRequestsCount,
    tablesCounts,
  ] = await Promise.all([
    Branch.countDocuments({ organizationId: orgObjId }),
    Branch.countDocuments({ organizationId: orgObjId, status: "ACTIVE" }),
    Department.countDocuments(deptFilter),
    User.countDocuments({ organizationId: orgObjId }),
    User.countDocuments({ organizationId: orgObjId, status: "ACTIVE" }),
    Product.countDocuments({ organizationId: orgObjId }),
    Order.countDocuments({ organizationId: orgObjId }),
    AuditLog.find({ organizationId: orgObjId })
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Shift.find({
      organizationId: orgObjId,
      status: "OPEN",
      ...branchMatch,
    })
      .sort({ openedAt: -1 })
      .lean(),
    Order.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          status: "COMPLETED",
          createdAt: { $gte: startOfToday },
          ...branchMatch,
        },
      },
      {
        $group: {
          _id: null,
          totalSalesMinor: { $sum: "$totalMinor" },
          totalOrders: { $sum: 1 },
          totalDiscountsMinor: { $sum: "$discountAmountMinor" },
        },
      },
    ]),
    Order.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          status: "COMPLETED",
          createdAt: { $gte: sevenDaysAgo },
          ...branchMatch,
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt" },
          },
          salesMinor: { $sum: "$totalMinor" },
          orders: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    Order.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          status: "COMPLETED",
          createdAt: { $gte: sevenDaysAgo },
          ...branchMatch,
        },
      },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.categoryName",
          salesMinor: { $sum: "$items.lineTotalMinor" },
          quantity: { $sum: "$items.quantity" },
        },
      },
      { $sort: { salesMinor: -1 } },
      { $limit: 6 },
    ]),
    Order.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          status: "COMPLETED",
          createdAt: { $gte: sevenDaysAgo },
          ...branchMatch,
        },
      },
      {
        $group: {
          _id: "$paymentMethod",
          salesMinor: { $sum: "$totalMinor" },
          count: { $sum: 1 },
        },
      },
      { $sort: { salesMinor: -1 } },
    ]),
    Order.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          status: "COMPLETED",
          createdAt: { $gte: sevenDaysAgo },
          ...branchMatch,
        },
      },
      { $unwind: "$items" },
      {
        $group: {
          _id: {
            productId: "$items.productId",
            productName: "$items.productName",
          },
          quantitySold: { $sum: "$items.quantity" },
          revenueMinor: { $sum: "$items.lineTotalMinor" },
        },
      },
      { $sort: { revenueMinor: -1 } },
      { $limit: 6 },
    ]),
    Order.find({
      organizationId: orgObjId,
      status: "COMPLETED",
      ...branchMatch,
    })
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    BranchStock.find({
      organizationId: orgObjId,
      ...branchMatch,
      $expr: { $lte: ["$quantity", "$minStockLevel"] },
    })
      .sort({ quantity: 1 })
      .limit(8)
      .lean(),
    InventoryRequest.countDocuments({
      organizationId: orgObjId,
      status: "PENDING",
      ...branchMatch,
    }),
    OrderDraft.countDocuments({
      organizationId: orgObjId,
      status: "ACTIVE",
      ...branchMatch,
    }),
    CustomerOrderRequest.countDocuments({
      organizationId: orgObjId,
      status: "PENDING_REVIEW",
      ...branchMatch,
    }),
    Table.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          status: "ACTIVE",
          ...branchMatch,
        },
      },
      {
        $group: {
          _id: "$occupancyStatus",
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  // Enrich low stock alerts with product names & branch names
  const lowStockProductIds = Array.from(
    new Set(lowStockDocs.map((s) => s.productId.toString()))
  ).map((id) => new Types.ObjectId(id));
  const [lowProducts, allBranches] = await Promise.all([
    lowStockProductIds.length > 0
      ? Product.find({ _id: { $in: lowStockProductIds } })
          .select("_id name sku variations._id variations.name")
          .lean()
      : Promise.resolve([]),
    Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
  ]);

  const prodMap = new Map(lowProducts.map((p) => [p._id.toString(), p]));
  const branchNameMap = new Map(
    allBranches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
  );

  const lowStockAlerts = lowStockDocs.map((s) => {
    const p = prodMap.get(s.productId.toString());
    const v =
      p && s.variationId
        ? p.variations.find(
            (vr) => vr._id.toString() === s.variationId!.toString()
          )
        : null;
    return {
      id: s._id.toString(),
      productId: s.productId.toString(),
      productName: p?.name ?? "Product",
      variationName: v?.name ?? null,
      branchName: branchNameMap.get(s.branchId.toString()) ?? "Branch",
      quantity: s.quantity,
      minStockLevel: s.minStockLevel,
    };
  });

  // Build continuous 7-day sales trend series
  const trendLookup = new Map(
    salesTrendAgg.map((row) => [
      String(row._id),
      { salesMinor: Number(row.salesMinor || 0), orders: Number(row.orders || 0) },
    ])
  );
  const salesTrend: Array<{
    date: string;
    label: string;
    sales: number;
    salesMinor: number;
    orders: number;
  }> = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(startOfToday);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const found = trendLookup.get(key) ?? { salesMinor: 0, orders: 0 };
    salesTrend.push({
      date: key,
      label: d.toLocaleDateString("en-US", { weekday: "short", day: "numeric" }),
      sales: Math.round(found.salesMinor) / 100,
      salesMinor: found.salesMinor,
      orders: found.orders,
    });
  }

  const todayStats = todayOrdersAgg[0] ?? {
    totalSalesMinor: 0,
    totalOrders: 0,
    totalDiscountsMinor: 0,
  };
  const averageOrderValueMinor =
    todayStats.totalOrders > 0
      ? Math.round(todayStats.totalSalesMinor / todayStats.totalOrders)
      : 0;

  let occupiedTables = 0;
  let totalTables = 0;
  for (const row of tablesCounts) {
    totalTables += row.count;
    if (row._id === "OCCUPIED") occupiedTables = row.count;
  }

  const [stage3, financeData] = await Promise.all([
    getStage3DashboardData(organizationId, branchIdsFilter),
    options?.includeFinance
      ? getFinancialStatementsData(organizationId, { branchIdsFilter })
      : Promise.resolve(null),
  ]);

  return {
    organizationMetrics: {
      branchesCount,
      activeBranchesCount,
      departmentsCount,
      teamMembersCount,
      activeTeamCount,
      productsCount,
      totalOrdersCount,
    },
    stage3,
    finance: financeData
      ? {
          totalLiquidCashMinor: financeData.kpis.totalLiquidCashMinor,
          periodRevenueMinor: financeData.kpis.periodRevenueMinor,
          periodExpensesMinor: financeData.kpis.periodExpensesMinor,
          netProfitMinor: financeData.kpis.periodNetProfitMinor,
          accountsReceivableMinor: financeData.kpis.accountsReceivableMinor,
          accountsPayableMinor: financeData.kpis.accountsPayableMinor,
          unpostedEventsCount: financeData.unpostedEventsCount,
        }
      : null,
    operations: {
      todaySalesMinor: todayStats.totalSalesMinor,
      todayOrdersCount: todayStats.totalOrders,
      averageOrderValueMinor,
      activeShift: activeShifts[0]
        ? {
            id: activeShifts[0]._id.toString(),
            shiftNumber: activeShifts[0].shiftNumber,
            branchName:
              branchNameMap.get(activeShifts[0].branchId.toString()) ?? "Branch",
            openedByName: activeShifts[0].openedByName,
            openedAt: activeShifts[0].openedAt.toISOString(),
            runningSalesMinor: activeShifts[0].runningSalesMinor,
            runningOrdersCount: activeShifts[0].runningOrdersCount,
          }
        : null,
      activeShiftsCount: activeShifts.length,
      pendingInventoryRequestsCount,
      activeDraftsCount,
      pendingQrRequestsCount,
      occupiedTables,
      totalTables,
      lowStockCount: lowStockAlerts.length,
      lowStockAlerts,
      recentOrders: recentOrders.map((o) => ({
        id: o._id.toString(),
        orderNumber: o.orderNumber,
        orderType: o.orderType,
        tableNumber: o.tableNumber,
        paymentMethod: o.paymentMethod,
        itemCount: o.itemCount,
        totalMinor: o.totalMinor,
        cashierName: o.cashierName,
        createdAt: o.createdAt.toISOString(),
      })),
      topProducts: topProductsAgg.map((row) => ({
        productId: row._id.productId.toString(),
        name: row._id.productName as string,
        quantitySold: row.quantitySold as number,
        revenueMinor: row.revenueMinor as number,
        revenue: Math.round(row.revenueMinor) / 100,
      })),
      charts: {
        salesTrend,
        salesByCategory: salesByCategoryAgg.map((row) => ({
          name: (row._id as string) || "General",
          sales: Math.round(row.salesMinor) / 100,
          salesMinor: row.salesMinor as number,
          quantity: row.quantity as number,
        })),
        paymentDistribution: paymentDistAgg.map((row) => ({
          method: row._id as PaymentMethod,
          label:
            PAYMENT_METHOD_LABELS[row._id as PaymentMethod] || String(row._id),
          sales: Math.round(row.salesMinor) / 100,
          salesMinor: row.salesMinor as number,
          count: row.count as number,
        })),
      },
    },
    recentActivity: recentActivity.map((log) => ({
      id: log._id.toString(),
      action: log.action,
      entityType: log.entityType,
      actorName: log.actorName,
      actorRole: log.actorRole,
      summary: log.summary,
      createdAt: log.createdAt.toISOString(),
    })),
  };
}
