import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireModuleAccess } from "@/lib/tenant";
import { expensePaymentCreateSchema } from "@/lib/validators-stage3";
import { recordExpensePayment } from "@/services/expense.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("expense_payments", "canCreate");
    await connectDB();

    const { id } = await context.params;
    const body = await request.json();
    const parsed = expensePaymentCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid expense payment.",
        "VALIDATION_ERROR"
      );
    }

    const { payment, deduplicated } = await recordExpensePayment(
      ctx,
      id,
      parsed.data
    );

    return NextResponse.json(
      {
        deduplicated,
        payment: {
          id: payment._id.toString(),
          receiptNumber: payment.receiptNumber,
          amountMinor: payment.amountMinor,
          paymentMethod: payment.paymentMethod,
          paidAt: new Date(payment.paidAt).toISOString(),
        },
      },
      { status: deduplicated ? 200 : 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
