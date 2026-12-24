import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireSuperAdmin } from "@/lib/tenant";
import { BusinessAccessRequest } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

const patchSchema = z.object({
  status: z.enum(["PENDING", "CONTACTED", "APPROVED", "REJECTED"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireSuperAdmin();
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid request ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, "Invalid status value.", "VALIDATION_ERROR");
    }

    await connectDB();
    const updated = await BusinessAccessRequest.findByIdAndUpdate(
      id,
      {
        $set: {
          status: parsed.data.status,
          reviewedBy: new Types.ObjectId(admin.id),
          reviewedAt: new Date(),
        },
      },
      { new: true }
    ).lean();

    if (!updated) {
      throw new HttpError(404, "Access request not found.", "NOT_FOUND");
    }

    await writeAuditLog({
      actorId: admin.id,
      actorName: admin.name,
      actorRole: admin.role,
      action: "ACCESS_REQUEST_UPDATED",
      entityType: "BusinessAccessRequest",
      entityId: id,
      summary: `Marked access request for "${updated.businessName}" as ${parsed.data.status}.`,
    });

    return NextResponse.json({
      id: updated._id.toString(),
      status: updated.status,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
