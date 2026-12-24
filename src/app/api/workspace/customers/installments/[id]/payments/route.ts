import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireModuleAccess,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { installmentPaymentSchema } from "@/lib/validators-stage3";
import { InstallmentPlan } from "@/models";
import { recordInstallmentPayment } from "@/services/customer.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("installments", "canCreate");
    const { id } = await context.params;
    const body = await request.json();
    const parsed = installmentPaymentSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid installment payment.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);
    const { payment, deduplicated } = await recordInstallmentPayment(ctx, id, {
      ...parsed.data,
      branchId,
    });

    const updatedPlan = await InstallmentPlan.findById(id)
      .select("outstandingMinor")
      .lean();

    return NextResponse.json(
      {
        deduplicated,
        planOutstandingMinor: updatedPlan?.outstandingMinor ?? 0,
        payment: {
          id: payment._id.toString(),
          receiptNumber: payment.receiptNumber,
          planNumber: payment.planNumber,
          customerName: payment.customerName,
          amountMinor: payment.amountMinor,
          paymentMethod: payment.paymentMethod,
          allocations: payment.allocations,
          recordedByName: payment.recordedByName,
          paidAt: new Date(payment.paidAt).toISOString(),
        },
      },
      { status: deduplicated ? 200 : 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
