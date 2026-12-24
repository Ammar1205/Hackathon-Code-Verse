import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { CreditRepaymentMethod, CreditTransactionType } from "@/types";

export interface ICustomerCreditEntry extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId | null;
  customerId: Types.ObjectId;
  customerName: string;
  referenceNumber: string;
  idempotencyKey: string | null;
  orderId: Types.ObjectId | null;
  orderNumber: string | null;
  transactionType: CreditTransactionType;
  debitMinor: number;
  creditMinor: number;
  previousBalanceMinor: number;
  newBalanceMinor: number;
  paymentMethod: CreditRepaymentMethod | null;
  dueDate: Date | null;
  reversedEntryId: Types.ObjectId | null;
  recordedBy: Types.ObjectId | null;
  recordedByName: string;
  notes: string;
  createdAt: Date;
}

const CustomerCreditEntrySchema = new Schema<ICustomerCreditEntry>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", default: null },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    customerName: { type: String, required: true, trim: true },
    referenceNumber: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, default: null, trim: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    orderNumber: { type: String, default: null, trim: true },
    transactionType: {
      type: String,
      enum: ["CREDIT_SALE", "REPAYMENT", "OPENING_BALANCE", "REVERSAL"],
      required: true,
      index: true,
    },
    debitMinor: { type: Number, default: 0, min: 0 },
    creditMinor: { type: Number, default: 0, min: 0 },
    previousBalanceMinor: { type: Number, required: true, min: 0 },
    newBalanceMinor: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ["CASH", "CARD", "OTHER", null],
      default: null,
    },
    dueDate: { type: Date, default: null, index: true },
    reversedEntryId: {
      type: Schema.Types.ObjectId,
      ref: "CustomerCreditEntry",
      default: null,
    },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    recordedByName: { type: String, required: true, trim: true },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

CustomerCreditEntrySchema.index(
  { organizationId: 1, referenceNumber: 1 },
  { unique: true }
);
CustomerCreditEntrySchema.index(
  { organizationId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  }
);
CustomerCreditEntrySchema.index({ organizationId: 1, customerId: 1, createdAt: -1 });

export const CustomerCreditEntry: Model<ICustomerCreditEntry> =
  mongoose.models.CustomerCreditEntry ||
  mongoose.model<ICustomerCreditEntry>(
    "CustomerCreditEntry",
    CustomerCreditEntrySchema
  );
