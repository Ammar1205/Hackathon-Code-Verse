import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  hashPassword,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { handleApiError, HttpError, requireSession } from "@/lib/tenant";
import { changePasswordSchema } from "@/lib/validators";
import { User } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function POST(request: Request) {
  try {
    const sessionUser = await requireSession();
    if (sessionUser.username.startsWith("judge.")) {
      throw new HttpError(
        403,
        "Demo judge accounts cannot modify account credentials.",
        "DEMO_ACCOUNT_READONLY"
      );
    }
    const body = await request.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid password inputs.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const user = await User.findById(sessionUser.id).select("+passwordHash");
    if (!user) {
      throw new HttpError(404, "User account not found.", "NOT_FOUND");
    }

    const matches = await verifyPassword(
      parsed.data.currentPassword,
      user.passwordHash
    );
    if (!matches) {
      throw new HttpError(
        400,
        "Current password is incorrect.",
        "INVALID_CURRENT_PASSWORD"
      );
    }

    user.passwordHash = await hashPassword(parsed.data.newPassword);
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    // Re-issue session token with updated tokenVersion so current session stays signed in
    const newToken = await signSessionToken(
      {
        sub: user._id.toString(),
        role: user.role,
        organizationId: user.organizationId
          ? user.organizationId.toString()
          : null,
        tokenVersion: user.tokenVersion,
      },
      true
    );
    await setSessionCookie(newToken, true);

    await writeAuditLog({
      organizationId: user.organizationId
        ? user.organizationId.toString()
        : null,
      actorId: user._id.toString(),
      actorName: user.name,
      actorRole: user.role,
      action: "PASSWORD_CHANGED",
      entityType: "User",
      entityId: user._id.toString(),
      summary: `${user.name} updated their account password.`,
    });

    return NextResponse.json({
      success: true,
      message: "Password updated successfully.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
