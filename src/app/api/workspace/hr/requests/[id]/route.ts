import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireOrgAdminWithModule } from "@/lib/tenant";
import { requestReviewSchema } from "@/lib/validators-stage3";
import {
  reviewAttendanceRequest,
  reviewOvertimeRequest,
} from "@/services/hr.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdminWithModule(["overtime_requests", "attendance"]);
    await connectDB();

    const { id } = await context.params;
    const body = await request.json();
    const kind = body.kind === "OVERTIME" ? "OVERTIME" : "ATTENDANCE";
    const parsed = requestReviewSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid review payload.",
        "VALIDATION_ERROR"
      );
    }

    if (kind === "OVERTIME") {
      const updated = await reviewOvertimeRequest(
        ctx,
        id,
        parsed.data.action,
        parsed.data.approvedHours,
        parsed.data.reviewRemarks
      );
      return NextResponse.json({
        status: updated.status,
        approvedHours: updated.approvedHours,
      });
    }

    const updated = await reviewAttendanceRequest(
      ctx,
      id,
      parsed.data.action,
      parsed.data.reviewRemarks
    );
    return NextResponse.json({ status: updated.status });
  } catch (err) {
    return handleApiError(err);
  }
}
