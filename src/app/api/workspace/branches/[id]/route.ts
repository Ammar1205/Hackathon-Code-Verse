import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireOrgAdmin } from "@/lib/tenant";
import { branchSchema } from "@/lib/validators";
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
      throw new HttpError(400, "Invalid branch ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = branchSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid branch details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const orgObjectId = new Types.ObjectId(ctx.organizationId);

    const existing = await Branch.findOne({
      _id: new Types.ObjectId(id),
      organizationId: orgObjectId,
    });
    if (!existing) {
      throw new HttpError(404, "Branch not found.", "NOT_FOUND");
    }

    if (parsed.data.code) {
      const normalizedCode = parsed.data.code.toUpperCase();
      if (normalizedCode !== existing.code) {
        const dup = await Branch.findOne({
          organizationId: orgObjectId,
          code: normalizedCode,
          _id: { $ne: existing._id },
        }).lean();
        if (dup) {
          throw new HttpError(
            409,
            `Branch code "${normalizedCode}" is already in use.`,
            "DUPLICATE_BRANCH_CODE"
          );
        }
        existing.code = normalizedCode;
      }
    }

    if (parsed.data.name !== undefined) existing.name = parsed.data.name;
    if (parsed.data.address !== undefined) existing.address = parsed.data.address;
    if (parsed.data.phone !== undefined) existing.phone = parsed.data.phone;
    if (parsed.data.email !== undefined) existing.email = parsed.data.email;
    if (parsed.data.status !== undefined) existing.status = parsed.data.status;

    await existing.save();

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: existing._id.toString(),
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "BRANCH_UPDATED",
      entityType: "Branch",
      entityId: existing._id.toString(),
      summary: `${ctx.user.name} updated branch "${existing.name}" (${existing.code}).`,
    });

    return NextResponse.json({
      branch: {
        id: existing._id.toString(),
        organizationId: existing.organizationId.toString(),
        name: existing.name,
        code: existing.code,
        address: existing.address,
        phone: existing.phone,
        email: existing.email,
        status: existing.status,
        isDefault: existing.isDefault,
        createdAt: existing.createdAt.toISOString(),
        updatedAt: existing.updatedAt.toISOString(),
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
      throw new HttpError(400, "Invalid branch ID.", "INVALID_ID");
    }

    await connectDB();
    const orgObjectId = new Types.ObjectId(ctx.organizationId);
    const branch = await Branch.findOne({
      _id: new Types.ObjectId(id),
      organizationId: orgObjectId,
    });

    if (!branch) {
      throw new HttpError(404, "Branch not found.", "NOT_FOUND");
    }
    if (branch.isDefault) {
      throw new HttpError(
        400,
        "The primary default branch cannot be deleted. You can edit its details instead.",
        "CANNOT_DELETE_DEFAULT"
      );
    }

    await Department.updateMany(
      { organizationId: orgObjectId, branchId: branch._id },
      { $set: { branchId: null } }
    );
    await branch.deleteOne();

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "BRANCH_DELETED",
      entityType: "Branch",
      entityId: id,
      summary: `${ctx.user.name} deleted branch "${branch.name}" (${branch.code}).`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
