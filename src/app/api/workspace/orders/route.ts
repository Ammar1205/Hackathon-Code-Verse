import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireModuleAccess,
  resolveAuthorizedBranchFilter,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { finalizeOrderSchema } from "@/lib/validators-stage2";
import { Branch, Order, Shift, User } from "@/models";
import { finalizeOrder } from "@/services/order.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["order_desk", "pos_terminal", "shift_management"],
      "canView"
    );
    await connectDB();

    const { searchParams } = new URL(request.url);
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );

    const filter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) filter.branchId = { $in: branchFilter };

    const range = searchParams.get("range");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const orderType = searchParams.get("orderType");
    const paymentMethod = searchParams.get("paymentMethod");
    const status = searchParams.get("status");
    const cashierId = searchParams.get("cashierId");
    const search = searchParams.get("search")?.trim();
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 25)));

    if (range === "TODAY") {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      filter.createdAt = { $gte: start };
    } else if (startDate || endDate) {
      const dateCond: Record<string, Date> = {};
      if (startDate) dateCond.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        dateCond.$lte = end;
      }
      filter.createdAt = dateCond;
    }

    if (orderType && orderType !== "ALL") filter.orderType = orderType;
    if (paymentMethod && paymentMethod !== "ALL") filter.paymentMethod = paymentMethod;
    if (status && status !== "ALL") filter.status = status;
    if (cashierId && cashierId !== "ALL" && Types.ObjectId.isValid(cashierId)) {
      filter.cashierId = new Types.ObjectId(cashierId);
    }
    if (search) {
      filter.$or = [
        { orderNumber: { $regex: search, $options: "i" } },
        { tableNumber: { $regex: search, $options: "i" } },
        { customerName: { $regex: search, $options: "i" } },
        { cashierName: { $regex: search, $options: "i" } },
        { "items.productName": { $regex: search, $options: "i" } },
      ];
    }

    const [total, orders, summaryAgg, branches, shifts, staff] = await Promise.all([
      Order.countDocuments(filter),
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Order.aggregate([
        { $match: filter },
        {
          $group: {
            _id: null,
            totalSalesMinor: { $sum: "$totalMinor" },
            totalDiscountsMinor: { $sum: "$discountAmountMinor" },
            totalItems: { $sum: "$itemCount" },
          },
        },
      ]),
      Branch.find({ organizationId: orgObjId }).select("_id name code address phone").lean(),
      Shift.find({ organizationId: orgObjId }).select("_id shiftNumber").lean(),
      User.find({ organizationId: orgObjId }).select("_id name").lean(),
    ]);

    const branchMap = new Map(branches.map((b) => [b._id.toString(), b]));
    const shiftMap = new Map(shifts.map((s) => [s._id.toString(), s.shiftNumber]));

    return NextResponse.json({
      summary: {
        totalOrders: total,
        totalSalesMinor: summaryAgg[0]?.totalSalesMinor ?? 0,
        totalDiscountsMinor: summaryAgg[0]?.totalDiscountsMinor ?? 0,
        totalItems: summaryAgg[0]?.totalItems ?? 0,
      },
      staff: staff.map((s) => ({ id: s._id.toString(), name: s.name })),
      orders: orders.map((o) => {
        const b = branchMap.get(o.branchId.toString());
        return {
          id: o._id.toString(),
          orderNumber: o.orderNumber,
          branchId: o.branchId.toString(),
          branchName: b ? `${b.name} (${b.code})` : "Branch",
          branchAddress: b?.address || "",
          branchPhone: b?.phone || "",
          shiftId: o.shiftId.toString(),
          shiftNumber: shiftMap.get(o.shiftId.toString()) ?? "Shift",
          orderType: o.orderType,
          tableNumber: o.tableNumber,
          customerName: o.customerName,
          cashierId: o.cashierId.toString(),
          cashierName: o.cashierName,
          itemCount: o.itemCount,
          items: o.items.map((i) => ({
            productId: i.productId.toString(),
            productName: i.productName,
            variationName: i.variationName,
            sku: i.sku,
            unitSymbol: i.unitSymbol,
            quantity: i.quantity,
            unitPriceMinor: i.unitPriceMinor,
            lineTotalMinor: i.lineTotalMinor,
          })),
          discountName: o.discountName,
          subtotalMinor: o.subtotalMinor,
          discountAmountMinor: o.discountAmountMinor,
          totalMinor: o.totalMinor,
          paymentMethod: o.paymentMethod,
          cashReceivedMinor: o.cashReceivedMinor,
          changeAmountMinor: o.changeAmountMinor,
          status: o.status,
          notes: o.notes,
          createdAt: o.createdAt.toISOString(),
        };
      }),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("pos_terminal", "canCreate");
    const body = await request.json();
    const parsed = finalizeOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid checkout details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);
    const { order, deduplicated, installmentPlanNumber } = await finalizeOrder(ctx, {
      ...parsed.data,
      branchId,
    });

    const branch = await Branch.findById(branchId)
      .select("name code address phone")
      .lean();

    return NextResponse.json(
      {
        deduplicated,
        installmentPlanNumber: installmentPlanNumber ?? null,
        order: {
          id: order._id.toString(),
          orderNumber: order.orderNumber,
          orderType: order.orderType,
          tableNumber: order.tableNumber,
          customerName: order.customerName,
          installmentPlanNumber: installmentPlanNumber ?? null,
          cashierName: order.cashierName,
          branchName: branch ? `${branch.name} (${branch.code})` : "Branch",
          branchAddress: branch?.address || ctx.organization.address,
          branchPhone: branch?.phone || ctx.organization.phone,
          items: order.items.map((i) => ({
            productName: i.productName,
            variationName: i.variationName,
            sku: i.sku,
            unitSymbol: i.unitSymbol,
            quantity: i.quantity,
            unitPriceMinor: i.unitPriceMinor,
            lineTotalMinor: i.lineTotalMinor,
          })),
          discountName: order.discountName,
          subtotalMinor: order.subtotalMinor,
          discountAmountMinor: order.discountAmountMinor,
          totalMinor: order.totalMinor,
          paymentMethod: order.paymentMethod,
          cashReceivedMinor: order.cashReceivedMinor,
          changeAmountMinor: order.changeAmountMinor,
          notes: order.notes,
          createdAt: new Date(order.createdAt).toISOString(),
        },
      },
      { status: deduplicated ? 200 : 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
