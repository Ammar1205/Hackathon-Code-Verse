import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireModuleAccess } from "@/lib/tenant";
import { inventoryRequestActionSchema } from "@/lib/validators-stage2";
import { processInventoryRequestAction } from "@/services/inventory.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("inventory_requests", "canApprove");
    const { id } = await context.params;
    const body = await request.json();
    const parsed = inventoryRequestActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid review action.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const updated = await processInventoryRequestAction(ctx, id, parsed.data);

    return NextResponse.json({
      id: updated._id.toString(),
      status: updated.status,
      receivedQuantity: updated.receivedQuantity,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
