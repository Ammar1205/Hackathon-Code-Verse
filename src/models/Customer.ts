import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { CustomerType, RecordStatus } from "@/types";

export interface ICustomer extends Document {
  organizationId: Types.ObjectId;
  customerCode: string;
  fullName: string;
  phone: string;
  email: string;
  address: string;
  identificationNumber: string;
  customerType: CustomerType;
  creditLimitMinor: number;
  openingBalanceMinor: number;
  outstandingBalanceMinor: number;
  totalPurchasesMinor: number;
  totalPaidMinor: number;
  notes: string;
  status: RecordStatus;
  createdBy: Types.ObjectId | null;
  createdByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerSchema = new Schema<ICustomer>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    customerCode: { type: String, required: true, uppercase: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true, index: true },
    email: { type: String, default: "", lowercase: true, trim: true },
    address: { type: String, default: "", trim: true },
    identificationNumber: { type: String, default: "", trim: true },
    customerType: {
      type: String,
      enum: ["INDIVIDUAL", "BUSINESS", "WHOLESALE", "REGULAR"],
      default: "INDIVIDUAL",
    },
    creditLimitMinor: { type: Number, default: 0, min: 0 },
    openingBalanceMinor: { type: Number, default: 0, min: 0 },
    outstandingBalanceMinor: { type: Number, default: 0, min: 0 },
    totalPurchasesMinor: { type: Number, default: 0, min: 0 },
    totalPaidMinor: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    createdByName: { type: String, default: "System", trim: true },
  },
  { timestamps: true }
);

CustomerSchema.index({ organizationId: 1, customerCode: 1 }, { unique: true });
CustomerSchema.index({ organizationId: 1, fullName: 1 });

export const Customer: Model<ICustomer> =
  mongoose.models.Customer ||
  mongoose.model<ICustomer>("Customer", CustomerSchema);
