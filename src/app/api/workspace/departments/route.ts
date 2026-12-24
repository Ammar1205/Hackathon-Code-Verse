import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireModuleAccess,
  requireOrgAdmin,
} from "@/lib/tenant";
import { departmentSchema } from "@/lib/validators";
import { Branch, Department } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireModuleAccess("departments", "canView");
    await connectDB();

    const { searchParams } = new URL(request.url);
    const branchId = searchParams.get("branchId");
    const orgObjectId = new Types.ObjectId(ctx.organizationId);

    const filter: Record<string, unknown> = { organizationId: orgObjectId };
    if (branchId && branchId !== "ALL" && Types.ObjectId.isValid(branchId)) {
      filter.branchId = new Types.ObjectId(branchId);
    }

    const [departments, branches] = await Promise.all([
      Department.find(filter).sort({ createdAt: -1 }).lean(),
      Branch.find({ organizationId: orgObjectId }).select("_id name code").lean(),
    ]);

    const branchMap = new Map(branches.map((b) => [b._id.toString(), b.name]));

    return NextResponse.json({
      departments: departments.map((d) => ({
        id: d._id.toString(),
        organizationId: d.organizationId.toString(),
        branchId: d.branchId ? d.branchId.toString() : null,
        branchName: d.branchId ? branchMap.get(d.branchId.toString()) ?? null : null,
        name: d.name,
        description: d.description,
        status: d.status,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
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
    const parsed = departmentSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid department details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const orgObjectId = new Types.ObjectId(ctx.organizationId);
    let branchObjectId: Types.ObjectId | null = null;

    if (parsed.data.branchId) {
      if (!Types.ObjectId.isValid(parsed.data.branchId)) {
        throw new HttpError(400, "Invalid branch selection.", "INVALID_BRANCH");
      }
      const branch = await Branch.findOne({
        _id: new Types.ObjectId(parsed.data.branchId),
        organizationId: orgObjectId,
      }).lean();
      if (!branch) {
        throw new HttpError(
          404,
          "Selected branch does not belong to this organization.",
          "BRANCH_NOT_FOUND"
        );
      }
      branchObjectId = branch._id;
    }

    const dup = await Department.findOne({
      organizationId: orgObjectId,
      branchId: branchObjectId,
      name: { $regex: `^${parsed.data.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
    }).lean();
    if (dup) {
      throw new HttpError(
        409,
        `Department "${parsed.data.name}" already exists for this scope.`,
        "DUPLICATE_DEPARTMENT"
      );
    }

    const dept = await Department.create({
      organizationId: orgObjectId,
      branchId: branchObjectId,
      name: parsed.data.name,
      description: parsed.data.description,
      status: parsed.data.status,
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: branchObjectId ? branchObjectId.toString() : null,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "DEPARTMENT_CREATED",
      entityType: "Department",
      entityId: dept._id.toString(),
      summary: `${ctx.user.name} created department "${dept.name}".`,
    });

    return NextResponse.json(
      {
        department: {
          id: dept._id.toString(),
          organizationId: dept.organizationId.toString(),
          branchId: dept.branchId ? dept.branchId.toString() : null,
          name: dept.name,
          description: dept.description,
          status: dept.status,
          createdAt: dept.createdAt.toISOString(),
          updatedAt: dept.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
