import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { ExpensePaymentMethod } from "@/types";

export interface IExpensePayment extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  expenseId: Types.ObjectId;
  expenseNumber: string;
  expenseTitle: string;
  receiptNumber: string;
  idempotencyKey: string | null;
  amountMinor: number;
  paymentMethod: ExpensePaymentMethod;
  paymentAccount: string;
  paymentReference: string;
  paidAt: Date;
  recordedBy: Types.ObjectId | null;
  recordedByName: string;
  notes: string;
  createdAt: Date;
}

const ExpensePaymentSchema = new Schema<IExpensePayment>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    expenseId: {
      type: Schema.Types.ObjectId,
      ref: "Expense",
      required: true,
      index: true,
    },
    expenseNumber: { type: String, required: true, trim: true },
    expenseTitle: { type: String, required: true, trim: true },
    receiptNumber: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, default: null, trim: true },
    amountMinor: { type: Number, required: true, min: 1 },
    paymentMethod: {
      type: String,
      enum: ["CASH", "CARD", "BANK_TRANSFER", "OTHER"],
      default: "CASH",
    },
    paymentAccount: { type: String, default: "Petty Cash", trim: true },
    paymentReference: { type: String, default: "", trim: true },
    paidAt: { type: Date, default: Date.now, index: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    recordedByName: { type: String, required: true, trim: true },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

ExpensePaymentSchema.index(
  { organizationId: 1, receiptNumber: 1 },
  { unique: true }
);
ExpensePaymentSchema.index(
  { organizationId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  }
);

export const ExpensePayment: Model<IExpensePayment> =
  mongoose.models.ExpensePayment ||
  mongoose.model<IExpensePayment>("ExpensePayment", ExpensePaymentSchema);
