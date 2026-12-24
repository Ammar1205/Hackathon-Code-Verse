import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireModuleAccess } from "@/lib/tenant";
import { expenseReviewSchema } from "@/lib/validators-stage3";
import { reviewExpenseRequest } from "@/services/expense.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("expense_approvals", "canApprove");
    await connectDB();

    const { id } = await context.params;
    const body = await request.json();
    const parsed = expenseReviewSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid review payload.",
        "VALIDATION_ERROR"
      );
    }

    const updated = await reviewExpenseRequest(
      ctx,
      id,
      parsed.data.action,
      parsed.data.approvalRemarks
    );

    return NextResponse.json({
      expense: {
        id: updated._id.toString(),
        expenseNumber: updated.expenseNumber,
        approvalStatus: updated.approvalStatus,
        paymentStatus: updated.paymentStatus,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
