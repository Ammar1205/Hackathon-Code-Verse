import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireOrgAdminWithModule } from "@/lib/tenant";
import { accountInputSchema } from "@/lib/validators-stage4";
import { Account, JournalEntry } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdminWithModule(["chart_of_accounts", "transactions"]);
    await connectDB();

    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid account ID.", "INVALID_ID");
    }
    const body = await request.json();
    const parsed = accountInputSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid account update.",
        "VALIDATION_ERROR"
      );
    }

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const acct = await Account.findOne({
      _id: new Types.ObjectId(id),
      organizationId: orgObjId,
    });
    if (!acct) {
      throw new HttpError(404, "Account not found.", "NOT_FOUND");
    }

    if (parsed.data.name !== undefined) acct.name = parsed.data.name;
    if (parsed.data.description !== undefined)
      acct.description = parsed.data.description;
    if (parsed.data.status !== undefined && !acct.isSystem) {
      acct.status = parsed.data.status;
    }
    await acct.save();

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "ACCOUNT_UPDATED",
      entityType: "Account",
      entityId: acct._id.toString(),
      summary: `Updated account ${acct.code} — ${acct.name}.`,
    });

    return NextResponse.json({
      account: {
        id: acct._id.toString(),
        code: acct.code,
        name: acct.name,
        status: acct.status,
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
    const ctx = await requireOrgAdminWithModule(["chart_of_accounts", "transactions"]);
    await connectDB();

    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid account ID.", "INVALID_ID");
    }
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const acct = await Account.findOne({
      _id: new Types.ObjectId(id),
      organizationId: orgObjId,
    }).lean();
    if (!acct) {
      throw new HttpError(404, "Account not found.", "NOT_FOUND");
    }
    if (acct.isSystem) {
      throw new HttpError(
        409,
        "System chart of accounts entries cannot be deleted.",
        "SYSTEM_ACCOUNT"
      );
    }

    const postedCount = await JournalEntry.countDocuments({
      organizationId: orgObjId,
      "lines.accountId": acct._id,
    });
    if (postedCount > 0) {
      throw new HttpError(
        409,
        `Cannot delete account ${acct.code} because it has ${postedCount} posted journal transaction(s). Deactivate it instead.`,
        "ACCOUNT_HAS_TRANSACTIONS"
      );
    }

    await Account.deleteOne({ _id: acct._id, organizationId: orgObjId });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "ACCOUNT_DELETED",
      entityType: "Account",
      entityId: acct._id.toString(),
      summary: `Deleted custom account ${acct.code} — ${acct.name}.`,
    });

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
