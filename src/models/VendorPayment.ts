import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { ExpensePaymentMethod } from "@/types";

export interface IVendorPayment extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  vendorId: Types.ObjectId;
  vendorName: string;
  receiptNumber: string;
  idempotencyKey: string;
  amountMinor: number;
  paymentMethod: ExpensePaymentMethod;
  paymentReference: string;
  paidAt: Date;
  recordedBy: Types.ObjectId;
  recordedByName: string;
  notes: string;
  createdAt: Date;
}

const VendorPaymentSchema = new Schema<IVendorPayment>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    vendorId: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    vendorName: { type: String, required: true, trim: true },
    receiptNumber: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, required: true, trim: true },
    amountMinor: { type: Number, required: true, min: 1 },
    paymentMethod: {
      type: String,
      enum: ["CASH", "CARD", "BANK_TRANSFER", "OTHER"],
      default: "CASH",
    },
    paymentReference: { type: String, default: "", trim: true },
    paidAt: { type: Date, default: Date.now },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    recordedByName: { type: String, required: true, trim: true },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

VendorPaymentSchema.index(
  { organizationId: 1, idempotencyKey: 1 },
  { unique: true }
);
VendorPaymentSchema.index(
  { organizationId: 1, receiptNumber: 1 },
  { unique: true }
);

export const VendorPayment: Model<IVendorPayment> =
  mongoose.models.VendorPayment ||
  mongoose.model<IVendorPayment>("VendorPayment", VendorPaymentSchema);
