import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireOrgAdminWithModule } from "@/lib/tenant";
import { salaryPaymentCreateSchema } from "@/lib/validators-stage3";
import { recordSalaryPayment } from "@/services/hr.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdminWithModule("salary_payments");
    await connectDB();

    const { id } = await context.params;
    const body = await request.json();
    const parsed = salaryPaymentCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid salary payment.",
        "VALIDATION_ERROR"
      );
    }

    const { payment, deduplicated } = await recordSalaryPayment(ctx, id, parsed.data);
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
