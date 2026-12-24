import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, requireModuleAccess } from "@/lib/tenant";
import { confirmPurchaseReceipt } from "@/services/vendor.service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("vendors", "canEdit");
    const { id } = await context.params;
    await connectDB();

    const confirmed = await confirmPurchaseReceipt(ctx, id);
    return NextResponse.json({
      id: confirmed._id.toString(),
      status: confirmed.status,
      financialEventRef: confirmed.financialEventRef,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
