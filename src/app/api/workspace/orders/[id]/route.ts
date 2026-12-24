import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
} from "@/lib/tenant";
import { Branch, Order, Shift } from "@/models";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["order_desk", "pos_terminal", "shift_management"],
      "canView"
    );
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid order ID.", "INVALID_ID");
    }

    await connectDB();
    const order = await Order.findOne({
      _id: new Types.ObjectId(id),
      organizationId: new Types.ObjectId(ctx.organizationId),
    }).lean();
    if (!order) {
      throw new HttpError(404, "Order not found.", "NOT_FOUND");
    }

    const [branch, shift] = await Promise.all([
      Branch.findById(order.branchId).select("name code address phone").lean(),
      Shift.findById(order.shiftId).select("shiftNumber").lean(),
    ]);

    return NextResponse.json({
      order: {
        id: order._id.toString(),
        orderNumber: order.orderNumber,
        shiftNumber: shift?.shiftNumber ?? "Shift",
        branchName: branch ? `${branch.name} (${branch.code})` : "Branch",
        branchAddress: branch?.address || ctx.organization.address,
        branchPhone: branch?.phone || ctx.organization.phone,
        orderType: order.orderType,
        tableNumber: order.tableNumber,
        cashierName: order.cashierName,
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
        status: order.status,
        notes: order.notes,
        createdAt: order.createdAt.toISOString(),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
