import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { CreditRepaymentMethod } from "@/types";

export interface IInstallmentPayment extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  planId: Types.ObjectId;
  planNumber: string;
  customerId: Types.ObjectId;
  customerName: string;
  receiptNumber: string;
  idempotencyKey: string | null;
  amountMinor: number;
  paymentMethod: CreditRepaymentMethod;
  allocations: Array<{ installmentNumber: number; appliedMinor: number }>;
  recordedBy: Types.ObjectId | null;
  recordedByName: string;
  notes: string;
  paidAt: Date;
  createdAt: Date;
}

const InstallmentPaymentSchema = new Schema<IInstallmentPayment>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    planId: {
      type: Schema.Types.ObjectId,
      ref: "InstallmentPlan",
      required: true,
      index: true,
    },
    planNumber: { type: String, required: true, trim: true },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    customerName: { type: String, required: true, trim: true },
    receiptNumber: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, default: null, trim: true },
    amountMinor: { type: Number, required: true, min: 1 },
    paymentMethod: {
      type: String,
      enum: ["CASH", "CARD", "OTHER"],
      default: "CASH",
    },
    allocations: {
      type: [
        {
          installmentNumber: { type: Number, required: true },
          appliedMinor: { type: Number, required: true },
        },
      ],
      default: [],
    },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    recordedByName: { type: String, required: true, trim: true },
    notes: { type: String, default: "", trim: true },
    paidAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

InstallmentPaymentSchema.index(
  { organizationId: 1, receiptNumber: 1 },
  { unique: true }
);
InstallmentPaymentSchema.index(
  { organizationId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  }
);

export const InstallmentPayment: Model<IInstallmentPayment> =
  mongoose.models.InstallmentPayment ||
  mongoose.model<IInstallmentPayment>(
    "InstallmentPayment",
    InstallmentPaymentSchema
  );
