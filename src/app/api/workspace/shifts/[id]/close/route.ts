import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireModuleAccess } from "@/lib/tenant";
import { closeShiftSchema } from "@/lib/validators-stage2";
import { closeBranchShift } from "@/services/shift.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("shift_management", "canEdit");
    const { id } = await context.params;
    const body = await request.json();
    const parsed = closeShiftSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid closing details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const closed = await closeBranchShift(ctx, id, parsed.data);

    return NextResponse.json({
      id: closed._id.toString(),
      status: closed.status,
      closingReport: closed.closingReport,
      expectedCashMinor: closed.expectedCashMinor,
      actualCountedCashMinor: closed.actualCountedCashMinor,
      cashDifferenceMinor: closed.cashDifferenceMinor,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
