import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { handleApiError, HttpError, requireOrgAdmin } from "@/lib/tenant";
import { resetPasswordSchema } from "@/lib/validators";
import { User } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdmin();
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid user ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid new password.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const target = await User.findOne({
      _id: new Types.ObjectId(id),
      organizationId: new Types.ObjectId(ctx.organizationId),
    });

    if (!target) {
      throw new HttpError(404, "Team member not found.", "NOT_FOUND");
    }
    if (target.role !== "TEAM_MEMBER" && ctx.user.role !== "SUPER_ADMIN") {
      throw new HttpError(
        403,
        "You can only reset credentials for team members.",
        "FORBIDDEN"
      );
    }

    target.passwordHash = await hashPassword(parsed.data.newPassword);
    target.tokenVersion = (target.tokenVersion ?? 0) + 1;
    await target.save();

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "TEAM_PASSWORD_RESET",
      entityType: "User",
      entityId: target._id.toString(),
      summary: `${ctx.user.name} reset login credentials for "${target.username}".`,
    });

    return NextResponse.json({
      success: true,
      message: `Password reset for ${target.username}. Existing sessions were signed out.`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
