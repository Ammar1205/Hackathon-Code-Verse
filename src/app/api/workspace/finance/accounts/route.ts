import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireOrgAdmin,
} from "@/lib/tenant";
import { accountInputSchema } from "@/lib/validators-stage4";
import { Account, JournalEntry } from "@/models";
import { ensureDefaultChartOfAccounts } from "@/services/finance.service";
import { writeAuditLog } from "@/services/audit.service";
import { NORMAL_BALANCE_BY_CATEGORY } from "@/types";

export async function GET() {
  try {
    const ctx = await requireAnyModuleAccess(
      ["chart_of_accounts", "transactions", "reports"],
      "canView"
    );
    await connectDB();
    await ensureDefaultChartOfAccounts(ctx.organizationId);

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const [accounts, ledgerAgg] = await Promise.all([
      Account.find({ organizationId: orgObjId }).sort({ code: 1 }).lean(),
      JournalEntry.aggregate([
        { $match: { organizationId: orgObjId } },
        { $unwind: "$lines" },
        {
          $group: {
            _id: "$lines.accountId",
            debitMinor: { $sum: "$lines.debitMinor" },
            creditMinor: { $sum: "$lines.creditMinor" },
            lineCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const aggMap = new Map(
      ledgerAgg.map(
        (r: {
          _id: Types.ObjectId;
          debitMinor: number;
          creditMinor: number;
          lineCount: number;
        }) => [r._id.toString(), r]
      )
    );

    return NextResponse.json({
      accounts: accounts.map((a) => {
        const stat = aggMap.get(a._id.toString()) ?? {
          debitMinor: 0,
          creditMinor: 0,
          lineCount: 0,
        };
        const balanceMinor =
          a.normalBalance === "DEBIT"
            ? stat.debitMinor - stat.creditMinor
            : stat.creditMinor - stat.debitMinor;
        return {
          id: a._id.toString(),
          code: a.code,
          name: a.name,
          category: a.category,
          subType: a.subType,
          normalBalance: a.normalBalance,
          parentAccountId: a.parentAccountId ? a.parentAccountId.toString() : null,
          isSystem: a.isSystem,
          status: a.status,
          description: a.description,
          debitMinor: stat.debitMinor,
          creditMinor: stat.creditMinor,
          balanceMinor,
          transactionCount: stat.lineCount,
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireOrgAdmin();
    const hasFinance =
      ctx.effectiveModules.includes("chart_of_accounts") ||
      ctx.effectiveModules.includes("transactions");
    if (!hasFinance) {
      throw new HttpError(403, "Finance module is not enabled.", "MODULE_FORBIDDEN");
    }

    await connectDB();
    const body = await request.json();
    const parsed = accountInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid account details.",
        "VALIDATION_ERROR"
      );
    }

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const code = parsed.data.code.toUpperCase();
    const exists = await Account.findOne({ organizationId: orgObjId, code }).lean();
    if (exists) {
      throw new HttpError(
        409,
        `Account code "${code}" already exists in this organization.`,
        "DUPLICATE_ACCOUNT_CODE"
      );
    }

    const created = await Account.create({
      organizationId: orgObjId,
      code,
      name: parsed.data.name,
      category: parsed.data.category,
      subType: parsed.data.subType.toUpperCase(),
      normalBalance: NORMAL_BALANCE_BY_CATEGORY[parsed.data.category],
      parentAccountId:
        parsed.data.parentAccountId && Types.ObjectId.isValid(parsed.data.parentAccountId)
          ? new Types.ObjectId(parsed.data.parentAccountId)
          : null,
      isSystem: false,
      status: parsed.data.status,
      description: parsed.data.description,
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "ACCOUNT_CREATED",
      entityType: "Account",
      entityId: created._id.toString(),
      summary: `Created account ${created.code} — ${created.name} (${created.category}).`,
    });

    return NextResponse.json(
      {
        account: {
          id: created._id.toString(),
          code: created.code,
          name: created.name,
          category: created.category,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
