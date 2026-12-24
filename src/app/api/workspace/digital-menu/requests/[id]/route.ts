import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
} from "@/lib/tenant";
import { reviewCustomerOrderRequest } from "@/services/digital-menu.service";

const actionSchema = z.object({
  action: z.enum(["ACCEPT", "REJECT"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["order_drafts", "pos_terminal", "digital_menu"],
      "canEdit"
    );
    const { id } = await context.params;
    const body = await request.json();
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, "Invalid review action.", "VALIDATION_ERROR");
    }

    await connectDB();
    const result = await reviewCustomerOrderRequest(ctx, id, parsed.data.action);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
