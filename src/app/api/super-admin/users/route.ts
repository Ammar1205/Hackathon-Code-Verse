import { NextResponse } from "next/server";
import { connectDB } from "@/lib/db";
import { handleApiError, requireSuperAdmin } from "@/lib/tenant";
import { Organization, User } from "@/models";

export async function GET(request: Request) {
  try {
    await requireSuperAdmin();
    await connectDB();

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim();
    const role = searchParams.get("role");
    const status = searchParams.get("status");

    const filter: Record<string, unknown> = {};
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { username: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }
    if (role && role !== "ALL") filter.role = role;
    if (status && status !== "ALL") filter.status = status;

    const users = await User.find(filter)
      .select("-passwordHash")
      .sort({ createdAt: -1 })
      .lean();

    const orgIds = Array.from(
      new Set(
        users
          .map((u) => u.organizationId?.toString())
          .filter((id): id is string => Boolean(id))
      )
    );

    const orgs = await Organization.find({ _id: { $in: orgIds } })
      .select("_id name slug")
      .lean();
    const orgMap = new Map(orgs.map((o) => [o._id.toString(), o]));

    return NextResponse.json({
      users: users.map((u) => {
        const org = u.organizationId
          ? orgMap.get(u.organizationId.toString())
          : null;
        return {
          id: u._id.toString(),
          name: u.name,
          username: u.username,
          email: u.email ?? "",
          role: u.role,
          status: u.status,
          organizationId: u.organizationId ? u.organizationId.toString() : null,
          organizationName: org?.name ?? null,
          organizationSlug: org?.slug ?? null,
          lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
          createdAt: u.createdAt.toISOString(),
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
