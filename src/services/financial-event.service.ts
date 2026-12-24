import { Types, type ClientSession } from "mongoose";
import { FinancialEvent } from "@/models";
import { sessionOpts } from "@/lib/transactions";
import {
  isFinanceEnabledForOrg,
  postFinancialEventToJournal,
} from "@/services/finance.service";
import type { FinancialEventType } from "@/types";

export interface EmitFinancialEventInput {
  organizationId: string;
  branchId?: string | null;
  eventRef: string;
  eventType: FinancialEventType;
  sourceModule: string;
  sourceRecordId: string;
  sourceReference?: string;
  amountMinor: number;
  currency?: string;
  paymentMethod?: string | null;
  accountHint?: string | null;
  recordedBy?: string | null;
  recordedByName: string;
  notes?: string;
  occurredAt?: Date;
  session?: ClientSession | null;
}

const DIRECTION_MAP: Record<
  FinancialEventType,
  "INFLOW" | "OUTFLOW" | "NON_CASH"
> = {
  CASH_SALE: "INFLOW",
  CARD_SALE: "INFLOW",
  CREDIT_SALE: "NON_CASH",
  CREDIT_REPAYMENT: "INFLOW",
  EMI_SALE: "NON_CASH",
  EMI_DOWN_PAYMENT: "INFLOW",
  INSTALLMENT_REPAYMENT: "INFLOW",
  COGS_RECORDED: "NON_CASH",
  SALE_REFUND: "OUTFLOW",
  COGS_REVERSAL: "NON_CASH",
  VENDOR_PURCHASE: "NON_CASH",
  VENDOR_PAYMENT: "OUTFLOW",
  SALARY_ACCRUAL: "NON_CASH",
  SALARY_PAYMENT: "OUTFLOW",
  EXPENSE_APPROVAL: "NON_CASH",
  EXPENSE_PAYMENT: "OUTFLOW",
  OPENING_BALANCE: "NON_CASH",
  MANUAL_JOURNAL: "NON_CASH",
};

/**
 * Emits a deduplicated FinancialEvent linked to its source record.
 * When Finance is enabled for the organization, automatically posts the
 * corresponding balanced double-entry JournalEntry atomically inside the
 * active transaction session.
 */
export async function emitFinancialEvent(input: EmitFinancialEventInput) {
  if (input.amountMinor <= 0) return null;
  const orgObjId = new Types.ObjectId(input.organizationId);
  const opts = sessionOpts(input.session ?? null);

  const eventDoc = await FinancialEvent.findOneAndUpdate(
    { organizationId: orgObjId, eventRef: input.eventRef },
    {
      $setOnInsert: {
        organizationId: orgObjId,
        branchId:
          input.branchId && Types.ObjectId.isValid(input.branchId)
            ? new Types.ObjectId(input.branchId)
            : null,
        eventRef: input.eventRef,
        eventType: input.eventType,
        sourceModule: input.sourceModule,
        sourceRecordId: input.sourceRecordId,
        sourceReference: input.sourceReference || "",
        amountMinor: input.amountMinor,
        currency: (input.currency || "PKR").toUpperCase(),
        paymentMethod: input.paymentMethod ?? null,
        accountHint: input.accountHint ?? null,
        cashFlowDirection: DIRECTION_MAP[input.eventType],
        recordedBy:
          input.recordedBy && Types.ObjectId.isValid(input.recordedBy)
            ? new Types.ObjectId(input.recordedBy)
            : null,
        recordedByName: input.recordedByName,
        notes: input.notes || "",
        journalPosted: false,
        journalEntryId: null,
        occurredAt: input.occurredAt ?? new Date(),
      },
    },
    { upsert: true, new: true, ...opts }
  );

  // Automatically post balanced double-entry journal ONLY if Finance is enabled for this org
  if (eventDoc && !eventDoc.journalPosted) {
    const financeEnabled = await isFinanceEnabledForOrg(
      input.organizationId,
      input.session ?? null
    );
    if (financeEnabled) {
      await postFinancialEventToJournal(eventDoc, input.session ?? null);
    }
  }

  return eventDoc;
}
