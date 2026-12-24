import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { setActiveOrgCookie } from "@/lib/auth";
import { handleApiError, HttpError, requireSuperAdmin } from "@/lib/tenant";
import { Organization } from "@/models";

const switchSchema = z.object({
  organizationId: z.string().nullable(),
});

export async function POST(request: Request) {
  try {
    await requireSuperAdmin();
    const body = await request.json();
    const parsed = switchSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(400, "Invalid switch request.", "VALIDATION_ERROR");
    }

    if (!parsed.data.organizationId) {
      await setActiveOrgCookie(null);
      return NextResponse.json({
        organizationId: null,
        redirectTo: "/super-admin",
      });
    }

    if (!Types.ObjectId.isValid(parsed.data.organizationId)) {
      throw new HttpError(400, "Invalid organization ID.", "INVALID_ID");
    }

    await connectDB();
    const org = await Organization.findById(parsed.data.organizationId)
      .select("_id name")
      .lean();
    if (!org) {
      throw new HttpError(404, "Organization not found.", "NOT_FOUND");
    }

    await setActiveOrgCookie(org._id.toString());
    return NextResponse.json({
      organizationId: org._id.toString(),
      organizationName: org.name,
      redirectTo: "/workspace",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
