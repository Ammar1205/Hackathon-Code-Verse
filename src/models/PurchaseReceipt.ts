import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { PurchasePaymentStatus, PurchaseReceiptStatus } from "@/types";

export interface IPurchaseReceiptItem {
  productId: Types.ObjectId;
  productName: string;
  variationId: Types.ObjectId | null;
  variationName: string | null;
  sku: string;
  quantity: number;
  purchasePriceMinor: number;
  lineTotalMinor: number;
}

export interface IPurchaseReceipt extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  vendorId: Types.ObjectId;
  vendorName: string;
  receiptReference: string;
  receiptDate: Date;
  items: IPurchaseReceiptItem[];
  totalAmountMinor: number;
  paymentStatus: PurchasePaymentStatus;
  paidAmountMinor: number;
  status: PurchaseReceiptStatus;
  confirmedAt: Date | null;
  confirmedBy: Types.ObjectId | null;
  confirmedByName: string | null;
  financialEventRef: string | null;
  notes: string;
  createdBy: Types.ObjectId | null;
  createdByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const PurchaseReceiptItemSchema = new Schema<IPurchaseReceiptItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true, trim: true },
    variationId: { type: Schema.Types.ObjectId, default: null },
    variationName: { type: String, default: null, trim: true },
    sku: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    purchasePriceMinor: { type: Number, required: true, min: 0 },
    lineTotalMinor: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const PurchaseReceiptSchema = new Schema<IPurchaseReceipt>(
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
    vendorId: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      required: true,
      index: true,
    },
    vendorName: { type: String, required: true, trim: true },
    receiptReference: { type: String, required: true, trim: true },
    receiptDate: { type: Date, required: true, default: Date.now },
    items: { type: [PurchaseReceiptItemSchema], required: true },
    totalAmountMinor: { type: Number, required: true, min: 0 },
    paymentStatus: {
      type: String,
      enum: ["PAID", "PARTIAL", "UNPAID"],
      default: "PAID",
    },
    paidAmountMinor: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["DRAFT", "CONFIRMED"],
      default: "DRAFT",
      index: true,
    },
    confirmedAt: { type: Date, default: null },
    confirmedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    confirmedByName: { type: String, default: null, trim: true },
    financialEventRef: { type: String, default: null, trim: true },
    notes: { type: String, default: "", trim: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    createdByName: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

PurchaseReceiptSchema.index(
  { organizationId: 1, receiptReference: 1 },
  { unique: true }
);

export const PurchaseReceipt: Model<IPurchaseReceipt> =
  mongoose.models.PurchaseReceipt ||
  mongoose.model<IPurchaseReceipt>("PurchaseReceipt", PurchaseReceiptSchema);
