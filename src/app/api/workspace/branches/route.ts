import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireModuleAccess,
  requireOrgAdmin,
} from "@/lib/tenant";
import { branchSchema } from "@/lib/validators";
import { Branch } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function GET() {
  try {
    const ctx = await requireModuleAccess("branches", "canView");
    await connectDB();

    const branches = await Branch.find({
      organizationId: new Types.ObjectId(ctx.organizationId),
    })
      .sort({ isDefault: -1, createdAt: -1 })
      .lean();

    return NextResponse.json({
      branches: branches.map((b) => ({
        id: b._id.toString(),
        organizationId: b.organizationId.toString(),
        name: b.name,
        code: b.code,
        address: b.address,
        phone: b.phone,
        email: b.email,
        status: b.status,
        isDefault: b.isDefault,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireOrgAdmin();
    const body = await request.json();
    const parsed = branchSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid branch details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const orgObjectId = new Types.ObjectId(ctx.organizationId);
    const code = parsed.data.code.toUpperCase();

    const existing = await Branch.findOne({
      organizationId: orgObjectId,
      code,
    }).lean();
    if (existing) {
      throw new HttpError(
        409,
        `Branch code "${code}" already exists in this organization.`,
        "DUPLICATE_BRANCH_CODE"
      );
    }

    const branch = await Branch.create({
      organizationId: orgObjectId,
      name: parsed.data.name,
      code,
      address: parsed.data.address,
      phone: parsed.data.phone,
      email: parsed.data.email,
      status: parsed.data.status,
      isDefault: false,
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: branch._id.toString(),
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "BRANCH_CREATED",
      entityType: "Branch",
      entityId: branch._id.toString(),
      summary: `${ctx.user.name} created branch "${branch.name}" (${branch.code}).`,
    });

    return NextResponse.json(
      {
        branch: {
          id: branch._id.toString(),
          organizationId: branch.organizationId.toString(),
          name: branch.name,
          code: branch.code,
          address: branch.address,
          phone: branch.phone,
          email: branch.email,
          status: branch.status,
          isDefault: branch.isDefault,
          createdAt: branch.createdAt.toISOString(),
          updatedAt: branch.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
