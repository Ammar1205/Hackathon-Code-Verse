import { Types, type ClientSession } from "mongoose";
import {
  Account,
  FinancialEvent,
  JournalEntry,
  OrganizationModule,
  type IAccount,
  type IFinancialEvent,
  type IJournalLine,
} from "@/models";
import { HttpError, type TenantContext } from "@/lib/tenant";
import { toMinor } from "@/lib/money";
import { runWithOptionalTransaction, sessionOpts } from "@/lib/transactions";
import { generateNextSequenceCode } from "@/services/inventory.service";
import { writeAuditLog } from "@/services/audit.service";
import {
  NORMAL_BALANCE_BY_CATEGORY,
  type AccountCategory,
  type FinancialEventType,
} from "@/types";

export interface DefaultAccountSpec {
  code: string;
  name: string;
  category: AccountCategory;
  subType: string;
  description: string;
}

export const DEFAULT_CHART_OF_ACCOUNTS: DefaultAccountSpec[] = [
  // Assets
  { code: "1010", name: "Cash on Hand", category: "ASSET", subType: "CASH", description: "Branch cash drawers and petty cash" },
  { code: "1020", name: "Bank & Card Clearing", category: "ASSET", subType: "BANK", description: "Operating bank accounts and card payment receipts" },
  { code: "1100", name: "Accounts Receivable", category: "ASSET", subType: "ACCOUNTS_RECEIVABLE", description: "Customer credit balances and installment receivables" },
  { code: "1200", name: "Inventory Asset", category: "ASSET", subType: "INVENTORY", description: "Merchandise and stock held for sale" },
  { code: "1300", name: "Other Assets", category: "ASSET", subType: "OTHER_ASSET", description: "Deposits, prepayments, and miscellaneous assets" },

  // Liabilities
  { code: "2010", name: "Accounts Payable", category: "LIABILITY", subType: "ACCOUNTS_PAYABLE", description: "Vendor payables and approved unpaid expenses" },
  { code: "2020", name: "Salaries Payable", category: "LIABILITY", subType: "SALARIES_PAYABLE", description: "Accrued employee salaries awaiting disbursement" },
  { code: "2090", name: "Other Liabilities", category: "LIABILITY", subType: "OTHER_LIABILITY", description: "Short-term obligations and accrued liabilities" },

  // Equity
  { code: "3010", name: "Owner Capital", category: "EQUITY", subType: "OWNER_CAPITAL", description: "Owner invested capital and opening equity offset" },
  { code: "3020", name: "Retained Earnings", category: "EQUITY", subType: "RETAINED_EARNINGS", description: "Accumulated business profits retained" },
  { code: "3030", name: "Owner Drawings", category: "EQUITY", subType: "OWNER_DRAWINGS", description: "Owner withdrawals from business equity" },

  // Revenue
  { code: "4010", name: "Sales Revenue", category: "REVENUE", subType: "SALES_REVENUE", description: "Gross revenue from POS, credit, and installment sales" },
  { code: "4020", name: "Other Income", category: "REVENUE", subType: "OTHER_INCOME", description: "Non-operating or miscellaneous income" },

  // Expenses
  { code: "5010", name: "Cost of Goods Sold", category: "EXPENSE", subType: "COGS", description: "Direct inventory cost of sold products" },
  { code: "5100", name: "Salaries Expense", category: "EXPENSE", subType: "SALARIES_EXPENSE", description: "Payroll and staff compensation costs" },
  { code: "5200", name: "Rent Expense", category: "EXPENSE", subType: "RENT", description: "Branch and premises rent costs" },
  { code: "5300", name: "Utilities Expense", category: "EXPENSE", subType: "UTILITIES", description: "Electricity, gas, water, and telecom bills" },
  { code: "5400", name: "Operating Expenses", category: "EXPENSE", subType: "OPERATING_EXPENSE", description: "Transportation, maintenance, marketing, and supplies" },
  { code: "5900", name: "Other Expenses", category: "EXPENSE", subType: "OTHER_EXPENSE", description: "Miscellaneous approved expenses" },
];

export interface RawJournalLineInput {
  accountId: string;
  debitMinor: number;
  creditMinor: number;
  memo?: string;
}

/**
 * Pure validator enforcing strict double-entry integrity in integer minor units.
 */
export function validateBalancedJournalLines(lines: RawJournalLineInput[]): {
  totalDebitMinor: number;
  totalCreditMinor: number;
} {
  if (!lines || lines.length < 2) {
    throw new HttpError(
      400,
      "A journal entry must contain at least two lines.",
      "INVALID_JOURNAL_LINES"
    );
  }

  let totalDebitMinor = 0;
  let totalCreditMinor = 0;

  for (const line of lines) {
    const d = Math.round(line.debitMinor);
    const c = Math.round(line.creditMinor);
    if (!Number.isFinite(d) || !Number.isFinite(c) || d < 0 || c < 0) {
      throw new HttpError(
        400,
        "Journal line amounts must be non-negative integers.",
        "INVALID_JOURNAL_AMOUNT"
      );
    }
    if (d > 0 && c > 0) {
      throw new HttpError(
        400,
        "A single journal line cannot have both a debit and a credit.",
        "BOTH_SIDES_NONZERO"
      );
    }
    if (d === 0 && c === 0) {
      throw new HttpError(
        400,
        "Each journal line must have a non-zero debit or credit amount.",
        "ZERO_JOURNAL_LINE"
      );
    }
    totalDebitMinor += d;
    totalCreditMinor += c;
  }

  if (totalDebitMinor <= 0 || totalDebitMinor !== totalCreditMinor) {
    throw new HttpError(
      400,
      `Journal entry is unbalanced: debits (${(totalDebitMinor / 100).toFixed(
        2
      )}) must equal credits (${(totalCreditMinor / 100).toFixed(2)}).`,
      "UNBALANCED_JOURNAL"
    );
  }

  return { totalDebitMinor, totalCreditMinor };
}

export async function isFinanceEnabledForOrg(
  organizationId: string,
  session?: ClientSession | null
): Promise<boolean> {
  const orgObjId = new Types.ObjectId(organizationId);
  const count = await OrganizationModule.countDocuments(
    {
      organizationId: orgObjId,
      moduleId: { $in: ["transactions", "chart_of_accounts"] },
      enabled: true,
    },
    session ? { session } : undefined
  );
  return count > 0;
}

/**
 * Idempotently creates the organization's default 19-account Chart of Accounts.
 */
export async function ensureDefaultChartOfAccounts(
  organizationId: string,
  session?: ClientSession | null
): Promise<Map<string, IAccount>> {
  const orgObjId = new Types.ObjectId(organizationId);
  const opts = sessionOpts(session ?? null);

  const existing = await Account.find({ organizationId: orgObjId }, null, opts).lean();
  const existingCodes = new Set(existing.map((a) => a.code));

  const missing = DEFAULT_CHART_OF_ACCOUNTS.filter(
    (spec) => !existingCodes.has(spec.code)
  );
  if (missing.length > 0) {
    await Account.bulkWrite(
      missing.map((spec) => ({
        updateOne: {
          filter: { organizationId: orgObjId, code: spec.code },
          update: {
            $setOnInsert: {
              organizationId: orgObjId,
              code: spec.code,
              name: spec.name,
              category: spec.category,
              subType: spec.subType,
              normalBalance: NORMAL_BALANCE_BY_CATEGORY[spec.category],
              parentAccountId: null,
              isSystem: true,
              status: "ACTIVE",
              description: spec.description,
            },
          },
          upsert: true,
        },
      })),
      session ? { session } : undefined
    );
  }

  const allAccounts = await Account.find({ organizationId: orgObjId }, null, opts);
  return new Map(allAccounts.map((a) => [a.code, a]));
}

/**
 * Pure accounting mapping helper: chooses Cash (1010) vs Bank/Card Clearing (1020).
 */
export function resolveCashOrBankCode(
  paymentMethod?: string | null,
  accountHint?: string | null
): "1010" | "1020" {
  const pm = (paymentMethod || "").toUpperCase();
  const hint = (accountHint || "").toLowerCase();
  if (
    pm === "CARD" ||
    pm === "BANK_TRANSFER" ||
    hint.includes("bank") ||
    hint.includes("card")
  ) {
    return "1020";
  }
  return "1010";
}

/**
 * Maps an expense category hint to the appropriate COA expense code.
 */
export function resolveExpenseAccountCode(accountHint?: string | null): string {
  const hint = (accountHint || "").toLowerCase();
  if (hint.includes("rent")) return "5200";
  if (hint.includes("utilit")) return "5300";
  if (hint.includes("salar") || hint.includes("payroll")) return "5100";
  if (hint.includes("misc") || hint.includes("other")) return "5900";
  return "5400";
}

/**
 * Pure mapping of a FinancialEvent into balanced debit/credit account-code pairs.
 */
export function mapFinancialEventToAccountLines(event: {
  eventType: FinancialEventType;
  amountMinor: number;
  paymentMethod?: string | null;
  accountHint?: string | null;
  notes?: string;
}): Array<{ accountCode: string; debitMinor: number; creditMinor: number; memo: string }> | null {
  const amt = Math.round(event.amountMinor);
  if (amt <= 0) return null;
  const memo = event.notes || event.eventType.replace(/_/g, " ");
  const cashOrBank = resolveCashOrBankCode(event.paymentMethod, event.accountHint);

  switch (event.eventType) {
    case "CASH_SALE":
      return [
        { accountCode: "1010", debitMinor: amt, creditMinor: 0, memo },
        { accountCode: "4010", debitMinor: 0, creditMinor: amt, memo },
      ];
    case "CARD_SALE":
      return [
        { accountCode: "1020", debitMinor: amt, creditMinor: 0, memo },
        { accountCode: "4010", debitMinor: 0, creditMinor: amt, memo },
      ];
    case "CREDIT_SALE":
    case "EMI_SALE":
      // Sale revenue recognized ONCE at invoice time; repayments reduce AR
      return [
        { accountCode: "1100", debitMinor: amt, creditMinor: 0, memo },
        { accountCode: "4010", debitMinor: 0, creditMinor: amt, memo },
      ];
    case "CREDIT_REPAYMENT":
    case "EMI_DOWN_PAYMENT":
    case "INSTALLMENT_REPAYMENT":
      // Receivable collection — NEVER counted as new sales revenue
      return [
        { accountCode: cashOrBank, debitMinor: amt, creditMinor: 0, memo },
        { accountCode: "1100", debitMinor: 0, creditMinor: amt, memo },
      ];
    case "COGS_RECORDED":
      return [
        { accountCode: "5010", debitMinor: amt, creditMinor: 0, memo },
        { accountCode: "1200", debitMinor: 0, creditMinor: amt, memo },
      ];
    case "SALE_REFUND": {
      const creditCode =
        (event.paymentMethod || "").toUpperCase() === "CREDIT_REVERSAL"
          ? "1100"
          : cashOrBank;
      return [
        { accountCode: "4010", debitMinor: amt, creditMinor: 0, memo },
        { accountCode: creditCode, debitMinor: 0, creditMinor: amt, memo },
      ];
    }
    case "COGS_REVERSAL":
      return [
        { accountCode: "1200", debitMinor: amt, creditMinor: 0, memo },
        { accountCode: "5010", debitMinor: 0, creditMinor: amt, memo },
      ];
    case "VENDOR_PURCHASE":
      // Inventory acquisition (asset), NOT an immediate operating expense
      return [
        { accountCode: "1200", debitMinor: amt, creditMinor: 0, memo },
        { accountCode: "2010", debitMinor: 0, creditMinor: amt, memo },
      ];
    case "VENDOR_PAYMENT":
      return [
        { accountCode: "2010", debitMinor: amt, creditMinor: 0, memo },
        { accountCode: cashOrBank, debitMinor: 0, creditMinor: amt, memo },
      ];
    case "EXPENSE_APPROVAL": {
      const expCode = resolveExpenseAccountCode(event.accountHint);
      return [
        { accountCode: expCode, debitMinor: amt, creditMinor: 0, memo },
        { accountCode: "2010", debitMinor: 0, creditMinor: amt, memo },
      ];
    }
    case "EXPENSE_PAYMENT":
      // Settles AP created at approval; prevents double-counting expense
      return [
        { accountCode: "2010", debitMinor: amt, creditMinor: 0, memo },
        { accountCode: cashOrBank, debitMinor: 0, creditMinor: amt, memo },
      ];
    case "SALARY_ACCRUAL":
      return [
        { accountCode: "5100", debitMinor: amt, creditMinor: 0, memo },
        { accountCode: "2020", debitMinor: 0, creditMinor: amt, memo },
      ];
    case "SALARY_PAYMENT":
      return [
        { accountCode: "2020", debitMinor: amt, creditMinor: 0, memo },
        { accountCode: cashOrBank, debitMinor: 0, creditMinor: amt, memo },
      ];
    default:
      return null;
  }
}

/**
 * Posts a balanced, immutable JournalEntry. Deduplicates via sourceEventRef.
 */
export async function postJournalEntry(params: {
  organizationId: string;
  branchId?: string | null;
  sourceEventRef?: string | null;
  transactionDate?: Date;
  description: string;
  sourceModule: string;
  sourceRecordId?: string | null;
  eventType: FinancialEventType;
  paymentMethod?: string | null;
  lines: RawJournalLineInput[];
  createdBy?: string | null;
  createdByName: string;
  reversedEntryId?: string | null;
  session?: ClientSession | null;
}) {
  const orgObjId = new Types.ObjectId(params.organizationId);
  const opts = sessionOpts(params.session ?? null);

  // Deduplicate by sourceEventRef if provided
  if (params.sourceEventRef) {
    const existing = await JournalEntry.findOne(
      { organizationId: orgObjId, sourceEventRef: params.sourceEventRef },
      null,
      opts
    ).lean();
    if (existing) {
      return { entry: existing, deduplicated: true };
    }
  }

  const { totalDebitMinor, totalCreditMinor } = validateBalancedJournalLines(
    params.lines
  );

  const accountIds = Array.from(new Set(params.lines.map((l) => l.accountId)));
  const invalidId = accountIds.find((id) => !Types.ObjectId.isValid(id));
  if (invalidId) {
    throw new HttpError(400, "Invalid account ID in journal lines.", "INVALID_ACCOUNT");
  }

  const accounts = await Account.find(
    {
      _id: { $in: accountIds.map((id) => new Types.ObjectId(id)) },
      organizationId: orgObjId,
      status: "ACTIVE",
    },
    null,
    opts
  ).lean();

  const acctMap = new Map(accounts.map((a) => [a._id.toString(), a]));
  const journalLines: IJournalLine[] = params.lines.map((line) => {
    const acct = acctMap.get(line.accountId);
    if (!acct) {
      throw new HttpError(
        400,
        "One or more selected accounts do not exist or are inactive.",
        "ACCOUNT_NOT_FOUND"
      );
    }
    return {
      accountId: acct._id,
      accountCode: acct.code,
      accountName: acct.name,
      accountCategory: acct.category,
      debitMinor: Math.round(line.debitMinor),
      creditMinor: Math.round(line.creditMinor),
      memo: line.memo || "",
    };
  });

  const count = await JournalEntry.countDocuments({ organizationId: orgObjId });
  const randSuffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  const baseCode = await generateNextSequenceCode("JRN", count);
  const referenceNumber = `${baseCode}-${randSuffix}`;

  const [created] = await JournalEntry.create(
    [
      {
        organizationId: orgObjId,
        branchId:
          params.branchId && Types.ObjectId.isValid(params.branchId)
            ? new Types.ObjectId(params.branchId)
            : null,
        referenceNumber,
        sourceEventRef: params.sourceEventRef || null,
        transactionDate: params.transactionDate ?? new Date(),
        postingDate: new Date(),
        description: params.description,
        sourceModule: params.sourceModule,
        sourceRecordId: params.sourceRecordId ?? null,
        eventType: params.eventType,
        paymentMethod: params.paymentMethod ?? null,
        status: "POSTED",
        reversedEntryId:
          params.reversedEntryId && Types.ObjectId.isValid(params.reversedEntryId)
            ? new Types.ObjectId(params.reversedEntryId)
            : null,
        reversalEntryId: null,
        totalDebitMinor,
        totalCreditMinor,
        lines: journalLines,
        createdBy:
          params.createdBy && Types.ObjectId.isValid(params.createdBy)
            ? new Types.ObjectId(params.createdBy)
            : null,
        createdByName: params.createdByName,
      },
    ],
    opts
  );

  return { entry: created.toObject(), deduplicated: false };
}

/**
 * Translates a persisted FinancialEvent into a balanced double-entry JournalEntry
 * when Finance is enabled for the organization. Idempotent via sourceEventRef.
 */
export async function postFinancialEventToJournal(
  event: Pick<
    IFinancialEvent,
    | "_id"
    | "organizationId"
    | "branchId"
    | "eventRef"
    | "eventType"
    | "sourceModule"
    | "sourceRecordId"
    | "sourceReference"
    | "amountMinor"
    | "paymentMethod"
    | "accountHint"
    | "recordedBy"
    | "recordedByName"
    | "notes"
    | "occurredAt"
  >,
  session?: ClientSession | null
) {
  const orgId = event.organizationId.toString();
  const mapped = mapFinancialEventToAccountLines({
    eventType: event.eventType,
    amountMinor: event.amountMinor,
    paymentMethod: event.paymentMethod,
    accountHint: event.accountHint,
    notes: event.notes,
  });
  if (!mapped) return null;

  const coaMap = await ensureDefaultChartOfAccounts(orgId, session);
  const rawLines: RawJournalLineInput[] = mapped.map((m) => {
    const acct = coaMap.get(m.accountCode);
    if (!acct) {
      throw new HttpError(
        500,
        `System account ${m.accountCode} missing from Chart of Accounts.`,
        "COA_MISSING"
      );
    }
    return {
      accountId: acct._id.toString(),
      debitMinor: m.debitMinor,
      creditMinor: m.creditMinor,
      memo: m.memo,
    };
  });

  const { entry } = await postJournalEntry({
    organizationId: orgId,
    branchId: event.branchId ? event.branchId.toString() : null,
    sourceEventRef: event.eventRef,
    transactionDate: event.occurredAt ?? new Date(),
    description:
      event.notes ||
      `${event.eventType.replace(/_/g, " ")} (${event.sourceReference || event.sourceRecordId})`,
    sourceModule: event.sourceModule,
    sourceRecordId: event.sourceRecordId,
    eventType: event.eventType,
    paymentMethod: event.paymentMethod,
    lines: rawLines,
    createdBy: event.recordedBy ? event.recordedBy.toString() : null,
    createdByName: event.recordedByName,
    session,
  });

  await FinancialEvent.updateOne(
    { _id: event._id },
    { $set: { journalPosted: true, journalEntryId: entry._id } },
    sessionOpts(session ?? null)
  );

  return entry;
}

/**
 * Controlled, idempotent historical reconciliation for organizations enabling Finance
 * after already recording POS, Inventory, Customer, HR, or Expense transactions.
 */
export async function reconcileUnpostedFinancialEvents(
  ctx: TenantContext,
  options?: { fromDate?: Date; toDate?: Date }
) {
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  await ensureDefaultChartOfAccounts(ctx.organizationId);

  const filter: Record<string, unknown> = {
    organizationId: orgObjId,
    journalPosted: { $ne: true },
  };
  if (options?.fromDate || options?.toDate) {
    const range: Record<string, Date> = {};
    if (options.fromDate) range.$gte = options.fromDate;
    if (options.toDate) range.$lte = options.toDate;
    filter.occurredAt = range;
  }

  const unposted = await FinancialEvent.find(filter)
    .sort({ occurredAt: 1 })
    .limit(500)
    .lean();

  let postedCount = 0;
  let skippedCount = 0;

  for (const ev of unposted) {
    const res = await postFinancialEventToJournal(ev);
    if (res) postedCount += 1;
    else skippedCount += 1;
  }

  if (postedCount > 0) {
    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "FINANCE_EVENTS_RECONCILED",
      entityType: "JournalEntry",
      entityId: ctx.organizationId,
      summary: `${ctx.user.name} reconciled ${postedCount} unposted financial event(s) into the double-entry ledger.`,
    });
  }

  return { postedCount, skippedCount, inspectedCount: unposted.length };
}

/**
 * Posts an immutable reversal entry offsetting a previously posted JournalEntry.
 */
export async function reverseJournalEntry(
  ctx: TenantContext,
  entryId: string,
  reason: string
) {
  if (!Types.ObjectId.isValid(entryId)) {
    throw new HttpError(400, "Invalid journal entry ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);

  const reversal = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const original = await JournalEntry.findOne(
      { _id: new Types.ObjectId(entryId), organizationId: orgObjId },
      null,
      opts
    );
    if (!original) {
      throw new HttpError(404, "Journal entry not found.", "NOT_FOUND");
    }
    if (original.status === "REVERSED" || original.reversalEntryId) {
      throw new HttpError(
        409,
        `Journal ${original.referenceNumber} has already been reversed.`,
        "ALREADY_REVERSED"
      );
    }

    const swappedLines: RawJournalLineInput[] = original.lines.map((l) => ({
      accountId: l.accountId.toString(),
      debitMinor: l.creditMinor,
      creditMinor: l.debitMinor,
      memo: `Reversal of ${original.referenceNumber}: ${reason}`,
    }));

    const { entry } = await postJournalEntry({
      organizationId: ctx.organizationId,
      branchId: original.branchId ? original.branchId.toString() : null,
      sourceEventRef: `REVERSAL:${original._id.toString()}`,
      transactionDate: new Date(),
      description: `Reversal of ${original.referenceNumber} — ${reason}`,
      sourceModule: "transactions",
      sourceRecordId: original._id.toString(),
      eventType: "MANUAL_JOURNAL",
      lines: swappedLines,
      createdBy: ctx.user.id,
      createdByName: ctx.user.name,
      reversedEntryId: original._id.toString(),
      session,
    });

    original.status = "REVERSED";
    original.reversalEntryId = entry._id;
    await original.save(opts);

    return { originalRef: original.referenceNumber, reversal: entry };
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "JOURNAL_REVERSED",
    entityType: "JournalEntry",
    entityId: reversal.reversal._id.toString(),
    summary: `${ctx.user.name} reversed journal ${reversal.originalRef} via ${reversal.reversal.referenceNumber}: ${reason}`,
  });

  return reversal.reversal;
}

/**
 * Controlled opening balance posting: offsets net debit/credit against Owner Capital (3010)
 * so organizations starting Finance later never recognize historical balances as new revenue.
 */
export async function postOpeningBalances(
  ctx: TenantContext,
  input: {
    branchId?: string | null;
    asOfDate?: string;
    notes?: string;
    idempotencyKey: string;
    balances: Array<{ accountId: string; amount: number; side: "DEBIT" | "CREDIT" }>;
  }
) {
  const coaMap = await ensureDefaultChartOfAccounts(ctx.organizationId);
  const capitalAcct = coaMap.get("3010");
  if (!capitalAcct) {
    throw new HttpError(500, "Owner Capital (3010) account missing.", "COA_MISSING");
  }

  const lines: RawJournalLineInput[] = [];
  let sumDebit = 0;
  let sumCredit = 0;

  for (const b of input.balances) {
    const minor = toMinor(b.amount);
    if (minor <= 0) continue;
    if (b.side === "DEBIT") {
      sumDebit += minor;
      lines.push({
        accountId: b.accountId,
        debitMinor: minor,
        creditMinor: 0,
        memo: "Opening balance",
      });
    } else {
      sumCredit += minor;
      lines.push({
        accountId: b.accountId,
        debitMinor: 0,
        creditMinor: minor,
        memo: "Opening balance",
      });
    }
  }

  // Auto-balance net equity offset to Owner Capital (3010) if not already balanced
  if (sumDebit !== sumCredit) {
    const diff = Math.abs(sumDebit - sumCredit);
    lines.push({
      accountId: capitalAcct._id.toString(),
      debitMinor: sumCredit > sumDebit ? diff : 0,
      creditMinor: sumDebit > sumCredit ? diff : 0,
      memo: "Opening balance equity offset",
    });
  }

  const result = await runWithOptionalTransaction(async (session) =>
    postJournalEntry({
      organizationId: ctx.organizationId,
      branchId: input.branchId || null,
      sourceEventRef: `OPENING_BALANCE:${input.idempotencyKey}`,
      transactionDate: input.asOfDate ? new Date(input.asOfDate) : new Date(),
      description: input.notes || "Opening Balance Entry",
      sourceModule: "transactions",
      eventType: "OPENING_BALANCE",
      lines,
      createdBy: ctx.user.id,
      createdByName: ctx.user.name,
      session,
    })
  );

  if (!result.deduplicated) {
    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId: input.branchId || null,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "OPENING_BALANCE_POSTED",
      entityType: "JournalEntry",
      entityId: result.entry._id.toString(),
      summary: `${ctx.user.name} posted opening balances (${result.entry.referenceNumber}).`,
    });
  }

  return result;
}

export interface AccountBalanceRow {
  accountId: string;
  code: string;
  name: string;
  category: AccountCategory;
  subType: string;
  normalBalance: "DEBIT" | "CREDIT";
  debitMinor: number;
  creditMinor: number;
  balanceMinor: number; // Positive in normal balance direction
}

/**
 * Pure financial statement builder from aggregated account debit/credit totals.
 */
export function buildStatementsFromAccountTotals(rows: AccountBalanceRow[]) {
  const trialTotalDebitMinor = rows.reduce((s, r) => s + r.debitMinor, 0);
  const trialTotalCreditMinor = rows.reduce((s, r) => s + r.creditMinor, 0);

  const revenueAccounts = rows.filter((r) => r.category === "REVENUE");
  const expenseAccounts = rows.filter((r) => r.category === "EXPENSE");
  const assetAccounts = rows.filter((r) => r.category === "ASSET");
  const liabilityAccounts = rows.filter((r) => r.category === "LIABILITY");
  const equityAccounts = rows.filter((r) => r.category === "EQUITY");

  const totalRevenueMinor = revenueAccounts.reduce((s, r) => s + r.balanceMinor, 0);
  const cogsMinor = expenseAccounts
    .filter((r) => r.subType === "COGS" || r.code === "5010")
    .reduce((s, r) => s + r.balanceMinor, 0);
  const grossProfitMinor = totalRevenueMinor - cogsMinor;
  const operatingExpensesMinor = expenseAccounts
    .filter((r) => r.subType !== "COGS" && r.code !== "5010")
    .reduce((s, r) => s + r.balanceMinor, 0);
  const totalExpensesMinor = cogsMinor + operatingExpensesMinor;
  const netProfitMinor = totalRevenueMinor - totalExpensesMinor;

  const totalAssetsMinor = assetAccounts.reduce((s, r) => s + r.balanceMinor, 0);
  const totalLiabilitiesMinor = liabilityAccounts.reduce(
    (s, r) => s + r.balanceMinor,
    0
  );
  // Owner Drawings (3030) has debit balance which reduces credit-normal equity naturally via credit - debit
  const baseEquityMinor = equityAccounts.reduce((s, r) => s + r.balanceMinor, 0);
  const totalEquityWithNetIncomeMinor = baseEquityMinor + netProfitMinor;

  const cashBalanceMinor = assetAccounts
    .filter((r) => r.subType === "CASH" || r.code === "1010")
    .reduce((s, r) => s + r.balanceMinor, 0);
  const bankBalanceMinor = assetAccounts
    .filter((r) => r.subType === "BANK" || r.code === "1020")
    .reduce((s, r) => s + r.balanceMinor, 0);
  const accountsReceivableMinor = assetAccounts
    .filter((r) => r.subType === "ACCOUNTS_RECEIVABLE" || r.code === "1100")
    .reduce((s, r) => s + r.balanceMinor, 0);
  const inventoryAssetMinor = assetAccounts
    .filter((r) => r.subType === "INVENTORY" || r.code === "1200")
    .reduce((s, r) => s + r.balanceMinor, 0);
  const accountsPayableMinor = liabilityAccounts
    .filter((r) => r.subType === "ACCOUNTS_PAYABLE" || r.code === "2010")
    .reduce((s, r) => s + r.balanceMinor, 0);
  const salariesPayableMinor = liabilityAccounts
    .filter((r) => r.subType === "SALARIES_PAYABLE" || r.code === "2020")
    .reduce((s, r) => s + r.balanceMinor, 0);

  return {
    trialBalance: {
      rows,
      totalDebitMinor: trialTotalDebitMinor,
      totalCreditMinor: trialTotalCreditMinor,
      isBalanced: trialTotalDebitMinor === trialTotalCreditMinor,
    },
    profitAndLoss: {
      revenueAccounts,
      expenseAccounts,
      totalRevenueMinor,
      cogsMinor,
      grossProfitMinor,
      operatingExpensesMinor,
      totalExpensesMinor,
      netProfitMinor,
    },
    balanceSheet: {
      assetAccounts,
      liabilityAccounts,
      equityAccounts,
      totalAssetsMinor,
      totalLiabilitiesMinor,
      baseEquityMinor,
      currentNetProfitMinor: netProfitMinor,
      totalEquityMinor: totalEquityWithNetIncomeMinor,
      totalLiabilitiesAndEquityMinor:
        totalLiabilitiesMinor + totalEquityWithNetIncomeMinor,
      isBalanced:
        totalAssetsMinor === totalLiabilitiesMinor + totalEquityWithNetIncomeMinor,
    },
    kpis: {
      cashBalanceMinor,
      bankBalanceMinor,
      totalLiquidCashMinor: cashBalanceMinor + bankBalanceMinor,
      accountsReceivableMinor,
      inventoryAssetMinor,
      accountsPayableMinor,
      salariesPayableMinor,
      totalRevenueMinor,
      totalExpensesMinor,
      grossProfitMinor,
      netProfitMinor,
    },
  };
}

/**
 * Computes real MongoDB-aggregated Trial Balance, P&L, Balance Sheet & Cash Flow.
 */
export async function getFinancialStatementsData(
  organizationId: string,
  options?: {
    branchIdsFilter?: Types.ObjectId[] | null;
    startDate?: Date;
    endDate?: Date;
  }
) {
  const orgObjId = new Types.ObjectId(organizationId);
  await ensureDefaultChartOfAccounts(organizationId);

  const match: Record<string, unknown> = { organizationId: orgObjId };
  if (options?.branchIdsFilter) {
    match.branchId = { $in: options.branchIdsFilter };
  }
  if (options?.startDate || options?.endDate) {
    const range: Record<string, Date> = {};
    if (options.startDate) range.$gte = options.startDate;
    if (options.endDate) range.$lte = options.endDate;
    match.transactionDate = range;
  }

  // Balance sheet is cumulative up to endDate; P&L respects [startDate, endDate]
  const bsMatch: Record<string, unknown> = { organizationId: orgObjId };
  if (options?.branchIdsFilter) bsMatch.branchId = { $in: options.branchIdsFilter };
  if (options?.endDate) bsMatch.transactionDate = { $lte: options.endDate };

  const [accounts, periodAgg, cumulativeAgg, cashFlowAgg, unpostedEventsCount] =
    await Promise.all([
      Account.find({ organizationId: orgObjId }).sort({ code: 1 }).lean(),
      JournalEntry.aggregate([
        { $match: match },
        { $unwind: "$lines" },
        {
          $group: {
            _id: "$lines.accountId",
            debitMinor: { $sum: "$lines.debitMinor" },
            creditMinor: { $sum: "$lines.creditMinor" },
          },
        },
      ]),
      JournalEntry.aggregate([
        { $match: bsMatch },
        { $unwind: "$lines" },
        {
          $group: {
            _id: "$lines.accountId",
            debitMinor: { $sum: "$lines.debitMinor" },
            creditMinor: { $sum: "$lines.creditMinor" },
          },
        },
      ]),
      JournalEntry.aggregate([
        { $match: match },
        { $unwind: "$lines" },
        { $match: { "lines.accountCode": { $in: ["1010", "1020"] } } },
        {
          $group: {
            _id: "$eventType",
            inflowMinor: { $sum: "$lines.debitMinor" },
            outflowMinor: { $sum: "$lines.creditMinor" },
          },
        },
      ]),
      FinancialEvent.countDocuments({
        organizationId: orgObjId,
        journalPosted: { $ne: true },
      }),
    ]);

  const toRows = (
    agg: Array<{ _id: Types.ObjectId; debitMinor: number; creditMinor: number }>
  ): AccountBalanceRow[] => {
    const map = new Map(agg.map((r) => [r._id.toString(), r]));
    return accounts.map((a) => {
      const m = map.get(a._id.toString()) ?? { debitMinor: 0, creditMinor: 0 };
      const balanceMinor =
        a.normalBalance === "DEBIT"
          ? m.debitMinor - m.creditMinor
          : m.creditMinor - m.debitMinor;
      return {
        accountId: a._id.toString(),
        code: a.code,
        name: a.name,
        category: a.category,
        subType: a.subType,
        normalBalance: a.normalBalance,
        debitMinor: m.debitMinor,
        creditMinor: m.creditMinor,
        balanceMinor,
      };
    });
  };

  const periodStatements = buildStatementsFromAccountTotals(toRows(periodAgg));
  const cumulativeStatements = buildStatementsFromAccountTotals(
    toRows(cumulativeAgg)
  );

  const cashFlowByActivity = cashFlowAgg.map(
    (c: { _id: string; inflowMinor: number; outflowMinor: number }) => ({
      eventType: c._id,
      label: c._id.replace(/_/g, " "),
      inflowMinor: c.inflowMinor,
      outflowMinor: c.outflowMinor,
      netMinor: c.inflowMinor - c.outflowMinor,
    })
  );

  const totalCashInflowMinor = cashFlowByActivity.reduce(
    (s, r) => s + r.inflowMinor,
    0
  );
  const totalCashOutflowMinor = cashFlowByActivity.reduce(
    (s, r) => s + r.outflowMinor,
    0
  );

  return {
    unpostedEventsCount,
    kpis: {
      ...cumulativeStatements.kpis,
      periodRevenueMinor: periodStatements.profitAndLoss.totalRevenueMinor,
      periodExpensesMinor: periodStatements.profitAndLoss.totalExpensesMinor,
      periodNetProfitMinor: periodStatements.profitAndLoss.netProfitMinor,
    },
    trialBalance: cumulativeStatements.trialBalance,
    profitAndLoss: periodStatements.profitAndLoss,
    balanceSheet: cumulativeStatements.balanceSheet,
    cashFlow: {
      activities: cashFlowByActivity,
      totalInflowMinor: totalCashInflowMinor,
      totalOutflowMinor: totalCashOutflowMinor,
      netCashFlowMinor: totalCashInflowMinor - totalCashOutflowMinor,
      endingCashMinor: cumulativeStatements.kpis.cashBalanceMinor,
      endingBankMinor: cumulativeStatements.kpis.bankBalanceMinor,
    },
  };
}
