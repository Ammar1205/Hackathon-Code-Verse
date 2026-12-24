import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { ExpensePaymentMethod } from "@/types";

export interface ISalaryPayment extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  salaryRecordId: Types.ObjectId;
  employeeId: Types.ObjectId;
  employeeName: string;
  salaryPeriod: string;
  receiptNumber: string;
  idempotencyKey: string | null;
  amountMinor: number;
  paymentMethod: ExpensePaymentMethod;
  paymentReference: string;
  paidAt: Date;
  recordedBy: Types.ObjectId | null;
  recordedByName: string;
  notes: string;
  createdAt: Date;
}

const SalaryPaymentSchema = new Schema<ISalaryPayment>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    salaryRecordId: {
      type: Schema.Types.ObjectId,
      ref: "SalaryRecord",
      required: true,
      index: true,
    },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    employeeName: { type: String, required: true, trim: true },
    salaryPeriod: { type: String, required: true },
    receiptNumber: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, default: null, trim: true },
    amountMinor: { type: Number, required: true, min: 1 },
    paymentMethod: {
      type: String,
      enum: ["CASH", "CARD", "BANK_TRANSFER", "OTHER"],
      default: "CASH",
    },
    paymentReference: { type: String, default: "", trim: true },
    paidAt: { type: Date, default: Date.now, index: true },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    recordedByName: { type: String, required: true, trim: true },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

SalaryPaymentSchema.index(
  { organizationId: 1, receiptNumber: 1 },
  { unique: true }
);
SalaryPaymentSchema.index(
  { organizationId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  }
);

export const SalaryPayment: Model<ISalaryPayment> =
  mongoose.models.SalaryPayment ||
  mongoose.model<ISalaryPayment>("SalaryPayment", SalaryPaymentSchema);
