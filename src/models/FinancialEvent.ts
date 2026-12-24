import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { FinancialEventType } from "@/types";

export interface IFinancialEvent extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId | null;
  eventRef: string;
  eventType: FinancialEventType;
  sourceModule: string;
  sourceRecordId: string;
  sourceReference: string;
  amountMinor: number;
  currency: string;
  paymentMethod: string | null;
  accountHint: string | null;
  cashFlowDirection: "INFLOW" | "OUTFLOW" | "NON_CASH";
  recordedBy: Types.ObjectId | null;
  recordedByName: string;
  notes: string;
  journalPosted: boolean;
  journalEntryId: Types.ObjectId | null;
  occurredAt: Date;
  createdAt: Date;
}

const FinancialEventSchema = new Schema<IFinancialEvent>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      default: null,
      index: true,
    },
    eventRef: { type: String, required: true, trim: true },
    eventType: {
      type: String,
      enum: [
        "CASH_SALE",
        "CARD_SALE",
        "CREDIT_SALE",
        "CREDIT_REPAYMENT",
        "EMI_SALE",
        "EMI_DOWN_PAYMENT",
        "INSTALLMENT_REPAYMENT",
        "COGS_RECORDED",
        "SALE_REFUND",
        "COGS_REVERSAL",
        "VENDOR_PURCHASE",
        "VENDOR_PAYMENT",
        "SALARY_ACCRUAL",
        "SALARY_PAYMENT",
        "EXPENSE_APPROVAL",
        "EXPENSE_PAYMENT",
        "OPENING_BALANCE",
        "MANUAL_JOURNAL",
      ],
      required: true,
      index: true,
    },
    sourceModule: { type: String, required: true, trim: true },
    sourceRecordId: { type: String, required: true, trim: true },
    sourceReference: { type: String, default: "", trim: true },
    amountMinor: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "PKR", uppercase: true, trim: true },
    paymentMethod: { type: String, default: null, trim: true },
    accountHint: { type: String, default: null, trim: true },
    cashFlowDirection: {
      type: String,
      enum: ["INFLOW", "OUTFLOW", "NON_CASH"],
      required: true,
    },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    recordedByName: { type: String, required: true, trim: true },
    notes: { type: String, default: "", trim: true },
    journalPosted: { type: Boolean, default: false, index: true },
    journalEntryId: {
      type: Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    occurredAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// Guarantees each source financial event is emitted at most once
FinancialEventSchema.index({ organizationId: 1, eventRef: 1 }, { unique: true });
FinancialEventSchema.index({ organizationId: 1, occurredAt: -1 });

export const FinancialEvent: Model<IFinancialEvent> =
  mongoose.models.FinancialEvent ||
  mongoose.model<IFinancialEvent>("FinancialEvent", FinancialEventSchema);
