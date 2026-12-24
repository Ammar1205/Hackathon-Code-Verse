import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type {
  AccountCategory,
  FinancialEventType,
  JournalPostingStatus,
} from "@/types";

export interface IJournalLine {
  accountId: Types.ObjectId;
  accountCode: string;
  accountName: string;
  accountCategory: AccountCategory;
  debitMinor: number;
  creditMinor: number;
  memo: string;
}

export interface IJournalEntry extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId | null;
  referenceNumber: string;
  sourceEventRef: string | null;
  transactionDate: Date;
  postingDate: Date;
  description: string;
  sourceModule: string;
  sourceRecordId: string | null;
  eventType: FinancialEventType;
  paymentMethod: string | null;
  status: JournalPostingStatus;
  reversedEntryId: Types.ObjectId | null;
  reversalEntryId: Types.ObjectId | null;
  totalDebitMinor: number;
  totalCreditMinor: number;
  lines: IJournalLine[];
  createdBy: Types.ObjectId | null;
  createdByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const JournalLineSchema = new Schema<IJournalLine>(
  {
    accountId: { type: Schema.Types.ObjectId, ref: "Account", required: true },
    accountCode: { type: String, required: true, trim: true },
    accountName: { type: String, required: true, trim: true },
    accountCategory: {
      type: String,
      enum: ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"],
      required: true,
    },
    debitMinor: { type: Number, required: true, min: 0 },
    creditMinor: { type: Number, required: true, min: 0 },
    memo: { type: String, default: "", trim: true },
  },
  { _id: false }
);

const JournalEntrySchema = new Schema<IJournalEntry>(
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
    referenceNumber: { type: String, required: true, trim: true },
    sourceEventRef: { type: String, default: null, trim: true },
    transactionDate: { type: Date, required: true, index: true },
    postingDate: { type: Date, required: true, default: Date.now },
    description: { type: String, required: true, trim: true },
    sourceModule: { type: String, required: true, trim: true, index: true },
    sourceRecordId: { type: String, default: null, trim: true },
    eventType: { type: String, required: true, trim: true, index: true },
    paymentMethod: { type: String, default: null, trim: true },
    status: {
      type: String,
      enum: ["POSTED", "REVERSED"],
      default: "POSTED",
      index: true,
    },
    reversedEntryId: {
      type: Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    reversalEntryId: {
      type: Schema.Types.ObjectId,
      ref: "JournalEntry",
      default: null,
    },
    totalDebitMinor: { type: Number, required: true, min: 1 },
    totalCreditMinor: { type: Number, required: true, min: 1 },
    lines: { type: [JournalLineSchema], required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    createdByName: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

JournalEntrySchema.index(
  { organizationId: 1, referenceNumber: 1 },
  { unique: true }
);
JournalEntrySchema.index(
  { organizationId: 1, sourceEventRef: 1 },
  {
    unique: true,
    partialFilterExpression: { sourceEventRef: { $type: "string" } },
  }
);
JournalEntrySchema.index({ organizationId: 1, transactionDate: -1 });
JournalEntrySchema.index({ organizationId: 1, "lines.accountId": 1 });

export const JournalEntry: Model<IJournalEntry> =
  mongoose.models.JournalEntry ||
  mongoose.model<IJournalEntry>("JournalEntry", JournalEntrySchema);
