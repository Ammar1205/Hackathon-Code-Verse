import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  filterModulesToOrgEnabled,
  handleApiError,
  HttpError,
  requireOrgAdmin,
} from "@/lib/tenant";
import { updateTeamMemberSchema } from "@/lib/validators";
import { Branch, User, UserModuleAccess } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdmin();
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid team member ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = updateTeamMemberSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid update payload.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const orgObjectId = new Types.ObjectId(ctx.organizationId);

    const target = await User.findOne({
      _id: new Types.ObjectId(id),
      organizationId: orgObjectId,
    });
    if (!target) {
      throw new HttpError(404, "Team member not found.", "NOT_FOUND");
    }
    if (target.role !== "TEAM_MEMBER" && ctx.user.role !== "SUPER_ADMIN") {
      throw new HttpError(
        403,
        "Only team member accounts can be modified here.",
        "CANNOT_MODIFY_ADMIN"
      );
    }

    if (parsed.data.name !== undefined) target.name = parsed.data.name;
    if (parsed.data.email !== undefined) {
      const normalized = parsed.data.email.trim().toLowerCase();
      if (normalized) {
        const dup = await User.findOne({
          email: normalized,
          _id: { $ne: target._id },
        }).lean();
        if (dup) {
          throw new HttpError(
            409,
            "Another account already uses this email.",
            "DUPLICATE_EMAIL"
          );
        }
        target.email = normalized;
      } else {
        target.email = undefined;
      }
    }

    if (parsed.data.employeeRefId !== undefined) {
      target.employeeRefId = parsed.data.employeeRefId || null;
    }

    if (parsed.data.status !== undefined) {
      target.status = parsed.data.status;
      if (parsed.data.status === "INACTIVE") {
        target.tokenVersion = (target.tokenVersion ?? 0) + 1;
      }
    }

    if (parsed.data.branchIds !== undefined) {
      const validIds = parsed.data.branchIds.filter((bid) =>
        Types.ObjectId.isValid(bid)
      );
      const orgBranches = validIds.length
        ? await Branch.find({
            _id: { $in: validIds.map((bid) => new Types.ObjectId(bid)) },
            organizationId: orgObjectId,
          })
            .select("_id")
            .lean()
        : [];
      target.branchIds = orgBranches.map((b) => b._id);
    }

    await target.save();

    if (parsed.data.moduleAccess !== undefined) {
      const allowedSet = new Set(
        filterModulesToOrgEnabled(
          parsed.data.moduleAccess.map((m) => m.moduleId),
          ctx.orgEnabledModules
        )
      );

      await UserModuleAccess.deleteMany({
        organizationId: orgObjectId,
        userId: target._id,
      });

      const filtered = parsed.data.moduleAccess.filter((m) =>
        allowedSet.has(m.moduleId as never)
      );

      if (filtered.length > 0) {
        await UserModuleAccess.insertMany(
          filtered.map((m) => ({
            organizationId: orgObjectId,
            userId: target._id,
            moduleId: m.moduleId,
            canView: true,
            canCreate: Boolean(m.canCreate),
            canEdit: Boolean(m.canEdit),
            canDelete: Boolean(m.canDelete),
            canApprove: Boolean(m.canApprove),
            assignedBy: Types.ObjectId.isValid(ctx.user.id)
              ? new Types.ObjectId(ctx.user.id)
              : null,
          }))
        );
      }
    }

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "TEAM_MEMBER_UPDATED",
      entityType: "User",
      entityId: target._id.toString(),
      summary: `${ctx.user.name} updated team member "${target.username}" (${target.status}).`,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
