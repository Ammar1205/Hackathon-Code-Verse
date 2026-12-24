import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { ApprovalStatus, ExpensePaymentStatus } from "@/types";

export interface IExpense extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  expenseNumber: string;
  title: string;
  categoryId: Types.ObjectId;
  categoryName: string;
  amountMinor: number;
  paidAmountMinor: number;
  remainingAmountMinor: number;
  expenseDate: Date;
  description: string;
  receiptUrl: string | null;
  submittedBy: Types.ObjectId;
  submittedByName: string;
  approvalStatus: ApprovalStatus;
  approvedBy: Types.ObjectId | null;
  approvedByName: string | null;
  approvedAt: Date | null;
  approvalRemarks: string;
  paymentStatus: ExpensePaymentStatus;
  createdAt: Date;
  updatedAt: Date;
}

const ExpenseSchema = new Schema<IExpense>(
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
      required: true,
      index: true,
    },
    expenseNumber: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "ExpenseCategory",
      required: true,
      index: true,
    },
    categoryName: { type: String, required: true, trim: true },
    amountMinor: { type: Number, required: true, min: 1 },
    paidAmountMinor: { type: Number, default: 0, min: 0 },
    remainingAmountMinor: { type: Number, required: true, min: 0 },
    expenseDate: { type: Date, required: true, default: Date.now, index: true },
    description: { type: String, default: "", trim: true },
    receiptUrl: { type: String, default: null },
    submittedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    submittedByName: { type: String, required: true, trim: true },
    approvalStatus: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    approvedByName: { type: String, default: null, trim: true },
    approvedAt: { type: Date, default: null },
    approvalRemarks: { type: String, default: "", trim: true },
    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PARTIALLY_PAID", "PAID"],
      default: "UNPAID",
      index: true,
    },
  },
  { timestamps: true }
);

ExpenseSchema.index({ organizationId: 1, expenseNumber: 1 }, { unique: true });

export const Expense: Model<IExpense> =
  mongoose.models.Expense || mongoose.model<IExpense>("Expense", ExpenseSchema);
