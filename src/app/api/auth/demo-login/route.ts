import { NextResponse } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import {
  clearSessionCookies,
  setSessionCookie,
  signSessionToken,
} from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/tenant";
import { Organization, User } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

const demoLoginSchema = z.object({
  target: z.enum(["restaurant", "retail"]),
});

const DEMO_TARGETS = {
  restaurant: {
    slug: "ozorko-demo-restaurant",
    username: "judge.restaurant",
    label: "Ozorko Demo Restaurant",
  },
  retail: {
    slug: "metro-mart-express",
    username: "judge.retail",
    label: "Metro Mart Express (Retail Demo)",
  },
} as const;

/**
 * Controlled one-click demo access for hackathon judges.
 * - Strictly restricted to seeded demo organizations (`isDemo: true`).
 * - Strictly restricted to non-admin `TEAM_MEMBER` judge accounts (`judge.*`).
 * - Never exposes Super Admin or production admin credentials.
 * - Clears previous active-org/branch cookies so switching demos never leaks stale state.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = demoLoginSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        "Select either the restaurant or retail demo workspace.",
        "INVALID_DEMO_TARGET"
      );
    }

    await connectDB();

    const spec = DEMO_TARGETS[parsed.data.target];
    const org = await Organization.findOne({
      slug: spec.slug,
      isDemo: true,
      status: "ACTIVE",
    }).lean();

    if (!org) {
      throw new HttpError(
        503,
        `Demo workspace "${spec.label}" is not initialized yet. Run "npm run seed" against your MongoDB database first.`,
        "DEMO_NOT_SEEDED"
      );
    }

    const demoUser = await User.findOne({
      organizationId: org._id,
      username: spec.username,
      role: "TEAM_MEMBER",
      status: "ACTIVE",
    }).lean();

    if (!demoUser) {
      throw new HttpError(
        503,
        `Restricted judge account "${spec.username}" is not seeded yet. Re-run "npm run seed" to initialize judge demo access.`,
        "DEMO_USER_NOT_SEEDED"
      );
    }

    // Clear previous session/branch/org cookies so switching demos starts clean
    await clearSessionCookies();

    const token = await signSessionToken(
      {
        sub: demoUser._id.toString(),
        role: "TEAM_MEMBER",
        organizationId: org._id.toString(),
        tokenVersion: demoUser.tokenVersion ?? 0,
      },
      false
    );

    await setSessionCookie(token, false);

    await writeAuditLog({
      organizationId: org._id.toString(),
      actorId: demoUser._id.toString(),
      actorName: demoUser.name,
      actorRole: "TEAM_MEMBER",
      action: "DEMO_SESSION_STARTED",
      entityType: "Organization",
      entityId: org._id.toString(),
      summary: `Judge entered restricted demo workspace "${org.name}".`,
    });

    return NextResponse.json({
      redirectTo: "/workspace",
      organizationName: org.name,
      target: parsed.data.target,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
