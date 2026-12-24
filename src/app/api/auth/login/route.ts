import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import {
  setActiveOrgCookie,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/tenant";
import { loginSchema } from "@/lib/validators";
import { Organization, User } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid login details.",
        "VALIDATION_ERROR"
      );
    }

    const { identifier, password, rememberMe } = parsed.data;
    const normalized = identifier.toLowerCase().trim();

    await connectDB();
    const user = await User.findOne({
      $or: [{ username: normalized }, { email: normalized }],
    }).select("+passwordHash");

    if (!user) {
      throw new HttpError(
        401,
        "Invalid username/email or password.",
        "INVALID_CREDENTIALS"
      );
    }

    if (user.status !== "ACTIVE") {
      throw new HttpError(
        403,
        "This account has been deactivated. Contact your administrator.",
        "ACCOUNT_INACTIVE"
      );
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      throw new HttpError(
        401,
        "Invalid username/email or password.",
        "INVALID_CREDENTIALS"
      );
    }

    // Verify organization is active for non-super-admin users
    if (user.role !== "SUPER_ADMIN") {
      if (!user.organizationId) {
        throw new HttpError(
          403,
          "No organization is associated with this account.",
          "NO_ORGANIZATION"
        );
      }
      const org = await Organization.findById(user.organizationId)
        .select("status name")
        .lean();
      if (!org || org.status !== "ACTIVE") {
        throw new HttpError(
          403,
          "Your organization workspace is currently inactive.",
          "ORG_INACTIVE"
        );
      }
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = await signSessionToken(
      {
        sub: user._id.toString(),
        role: user.role,
        organizationId: user.organizationId
          ? user.organizationId.toString()
          : null,
        tokenVersion: user.tokenVersion ?? 0,
      },
      Boolean(rememberMe)
    );

    await setSessionCookie(token, Boolean(rememberMe));
    if (user.role === "SUPER_ADMIN") {
      await setActiveOrgCookie(null);
    }

    await writeAuditLog({
      organizationId: user.organizationId
        ? user.organizationId.toString()
        : null,
      actorId: user._id.toString(),
      actorName: user.name,
      actorRole: user.role,
      action: "USER_LOGIN",
      entityType: "User",
      entityId: user._id.toString(),
      summary: `${user.name} (${user.username}) signed in.`,
    });

    const redirectTo =
      user.role === "SUPER_ADMIN" ? "/super-admin" : "/workspace";

    return NextResponse.json({
      user: {
        id: user._id.toString(),
        name: user.name,
        username: user.username,
        email: user.email ?? "",
        role: user.role,
        organizationId: user.organizationId
          ? user.organizationId.toString()
          : null,
      },
      redirectTo,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
