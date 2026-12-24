import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireOrgAdminWithModule } from "@/lib/tenant";
import { orderRefundSchema } from "@/lib/validators-stage4";
import { refundOrder } from "@/services/order.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdminWithModule(["order_desk", "pos_terminal"]);
    await connectDB();

    const { id } = await context.params;
    const body = await request.json();
    const parsed = orderRefundSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid refund request.",
        "VALIDATION_ERROR"
      );
    }

    const refunded = await refundOrder(ctx, id, parsed.data);
    return NextResponse.json({
      order: {
        id: refunded._id.toString(),
        orderNumber: refunded.orderNumber,
        status: refunded.status,
        refundMethod: refunded.refundMethod,
        restockedOnRefund: refunded.restockedOnRefund,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
