import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireOrgAdmin } from "@/lib/tenant";
import { departmentSchema } from "@/lib/validators";
import { Branch, Department } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdmin();
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid department ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = departmentSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid department details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const orgObjectId = new Types.ObjectId(ctx.organizationId);
    const dept = await Department.findOne({
      _id: new Types.ObjectId(id),
      organizationId: orgObjectId,
    });
    if (!dept) {
      throw new HttpError(404, "Department not found.", "NOT_FOUND");
    }

    if (parsed.data.branchId !== undefined) {
      if (parsed.data.branchId === null || parsed.data.branchId === "") {
        dept.branchId = null;
      } else {
        if (!Types.ObjectId.isValid(parsed.data.branchId)) {
          throw new HttpError(400, "Invalid branch ID.", "INVALID_BRANCH");
        }
        const branch = await Branch.findOne({
          _id: new Types.ObjectId(parsed.data.branchId),
          organizationId: orgObjectId,
        }).lean();
        if (!branch) {
          throw new HttpError(404, "Branch not found.", "BRANCH_NOT_FOUND");
        }
        dept.branchId = branch._id;
      }
    }

    if (parsed.data.name !== undefined) dept.name = parsed.data.name;
    if (parsed.data.description !== undefined)
      dept.description = parsed.data.description;
    if (parsed.data.status !== undefined) dept.status = parsed.data.status;

    await dept.save();

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: dept.branchId ? dept.branchId.toString() : null,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "DEPARTMENT_UPDATED",
      entityType: "Department",
      entityId: dept._id.toString(),
      summary: `${ctx.user.name} updated department "${dept.name}".`,
    });

    return NextResponse.json({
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
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdmin();
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid department ID.", "INVALID_ID");
    }

    await connectDB();
    const deleted = await Department.findOneAndDelete({
      _id: new Types.ObjectId(id),
      organizationId: new Types.ObjectId(ctx.organizationId),
    }).lean();

    if (!deleted) {
      throw new HttpError(404, "Department not found.", "NOT_FOUND");
    }

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "DEPARTMENT_DELETED",
      entityType: "Department",
      entityId: id,
      summary: `${ctx.user.name} deleted department "${deleted.name}".`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
