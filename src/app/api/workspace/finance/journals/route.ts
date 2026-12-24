import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireOrgAdmin,
  resolveAuthorizedBranchFilter,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import {
  manualJournalSchema,
  openingBalanceSchema,
} from "@/lib/validators-stage4";
import { toMinor } from "@/lib/money";
import { runWithOptionalTransaction } from "@/lib/transactions";
import { Branch, JournalEntry } from "@/models";
import {
  ensureDefaultChartOfAccounts,
  postJournalEntry,
  postOpeningBalances,
} from "@/services/finance.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["transactions", "chart_of_accounts", "reports"],
      "canView"
    );
    await connectDB();
    await ensureDefaultChartOfAccounts(ctx.organizationId);

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const { searchParams } = new URL(request.url);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );

    const filter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) filter.branchId = { $in: branchFilter };

    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const eventType = searchParams.get("eventType");
    const sourceModule = searchParams.get("sourceModule");
    const paymentMethod = searchParams.get("paymentMethod");
    const status = searchParams.get("status");
    const accountId = searchParams.get("accountId");
    const search = searchParams.get("search")?.trim();
    const sortBy = searchParams.get("sortBy") || "date_desc";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 25)));

    if (startDate || endDate) {
      const range: Record<string, Date> = {};
      if (startDate) range.$gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        range.$lte = end;
      }
      filter.transactionDate = range;
    }
    if (eventType && eventType !== "ALL") filter.eventType = eventType;
    if (sourceModule && sourceModule !== "ALL") filter.sourceModule = sourceModule;
    if (paymentMethod && paymentMethod !== "ALL") filter.paymentMethod = paymentMethod;
    if (status && status !== "ALL") filter.status = status;
    if (accountId && accountId !== "ALL" && Types.ObjectId.isValid(accountId)) {
      filter["lines.accountId"] = new Types.ObjectId(accountId);
    }
    if (search) {
      filter.$or = [
        { referenceNumber: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
        { createdByName: { $regex: search, $options: "i" } },
        { "lines.accountName": { $regex: search, $options: "i" } },
        { "lines.accountCode": { $regex: search, $options: "i" } },
      ];
    }

    const sortSpec: Record<string, 1 | -1> =
      sortBy === "date_asc"
        ? { transactionDate: 1, createdAt: 1 }
        : sortBy === "amount_desc"
          ? { totalDebitMinor: -1 }
          : sortBy === "amount_asc"
            ? { totalDebitMinor: 1 }
            : { transactionDate: -1, createdAt: -1 };

    const [total, entries, branches] = await Promise.all([
      JournalEntry.countDocuments(filter),
      JournalEntry.find(filter)
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
    ]);

    const branchMap = new Map(
      branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
    );

    return NextResponse.json({
      entries: entries.map((e) => ({
        id: e._id.toString(),
        referenceNumber: e.referenceNumber,
        branchId: e.branchId ? e.branchId.toString() : null,
        branchName: e.branchId
          ? branchMap.get(e.branchId.toString()) ?? "Branch"
          : "Organization-wide",
        transactionDate: e.transactionDate.toISOString(),
        postingDate: e.postingDate.toISOString(),
        description: e.description,
        sourceModule: e.sourceModule,
        sourceRecordId: e.sourceRecordId,
        eventType: e.eventType,
        paymentMethod: e.paymentMethod,
        status: e.status,
        reversedEntryId: e.reversedEntryId ? e.reversedEntryId.toString() : null,
        reversalEntryId: e.reversalEntryId ? e.reversalEntryId.toString() : null,
        totalDebitMinor: e.totalDebitMinor,
        totalCreditMinor: e.totalCreditMinor,
        createdByName: e.createdByName,
        lines: e.lines.map((l) => ({
          accountId: l.accountId.toString(),
          accountCode: l.accountCode,
          accountName: l.accountName,
          accountCategory: l.accountCategory,
          debitMinor: l.debitMinor,
          creditMinor: l.creditMinor,
          memo: l.memo,
        })),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireOrgAdmin();
    const hasFinance =
      ctx.effectiveModules.includes("transactions") ||
      ctx.effectiveModules.includes("chart_of_accounts");
    if (!hasFinance) {
      throw new HttpError(403, "Finance module is not enabled.", "MODULE_FORBIDDEN");
    }

    await connectDB();
    const body = await request.json();

    if (body.kind === "OPENING_BALANCE") {
      const parsed = openingBalanceSchema.safeParse(body);
      if (!parsed.success) {
        throw new HttpError(
          400,
          parsed.error.issues[0]?.message || "Invalid opening balance payload.",
          "VALIDATION_ERROR"
        );
      }
      const branchId = parsed.data.branchId
        ? await resolveAuthorizedBranchId(ctx, parsed.data.branchId)
        : null;
      const result = await postOpeningBalances(ctx, {
        ...parsed.data,
        branchId,
      });
      return NextResponse.json(
        {
          deduplicated: result.deduplicated,
          entry: {
            id: result.entry._id.toString(),
            referenceNumber: result.entry.referenceNumber,
            totalDebitMinor: result.entry.totalDebitMinor,
          },
        },
        { status: result.deduplicated ? 200 : 201 }
      );
    }

    const parsed = manualJournalSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid journal entry.",
        "VALIDATION_ERROR"
      );
    }

    const branchId = parsed.data.branchId
      ? await resolveAuthorizedBranchId(ctx, parsed.data.branchId)
      : null;

    const result = await runWithOptionalTransaction(async (session) =>
      postJournalEntry({
        organizationId: ctx.organizationId,
        branchId,
        sourceEventRef: `MANUAL:${parsed.data.idempotencyKey}`,
        transactionDate: parsed.data.transactionDate
          ? new Date(parsed.data.transactionDate)
          : new Date(),
        description: parsed.data.description,
        sourceModule: "transactions",
        eventType: "MANUAL_JOURNAL",
        lines: parsed.data.lines.map((l) => ({
          accountId: l.accountId,
          debitMinor: toMinor(l.debit),
          creditMinor: toMinor(l.credit),
          memo: l.memo,
        })),
        createdBy: ctx.user.id,
        createdByName: ctx.user.name,
        session,
      })
    );

    if (!result.deduplicated) {
      await writeAuditLog({
        organizationId: ctx.organizationId,
        branchId,
        actorId: ctx.user.id,
        actorName: ctx.user.name,
        actorRole: ctx.user.role,
        action: "MANUAL_JOURNAL_POSTED",
        entityType: "JournalEntry",
        entityId: result.entry._id.toString(),
        summary: `${ctx.user.name} posted manual journal ${result.entry.referenceNumber}: ${parsed.data.description}`,
      });
    }

    return NextResponse.json(
      {
        deduplicated: result.deduplicated,
        entry: {
          id: result.entry._id.toString(),
          referenceNumber: result.entry.referenceNumber,
          totalDebitMinor: result.entry.totalDebitMinor,
        },
      },
      { status: result.deduplicated ? 200 : 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
