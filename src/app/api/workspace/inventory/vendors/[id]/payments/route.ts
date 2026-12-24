import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireOrgAdminWithModule,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { vendorPaymentSchema } from "@/lib/validators-stage4";
import { recordVendorPayment } from "@/services/vendor.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdminWithModule("vendors");
    await connectDB();

    const { id } = await context.params;
    const body = await request.json();
    const parsed = vendorPaymentSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid vendor payment.",
        "VALIDATION_ERROR"
      );
    }

    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);
    const { payment, deduplicated } = await recordVendorPayment(ctx, id, {
      ...parsed.data,
      branchId,
    });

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
