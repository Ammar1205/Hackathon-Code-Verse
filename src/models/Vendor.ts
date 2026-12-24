import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { RecordStatus } from "@/types";

export interface IVendor extends Document {
  organizationId: Types.ObjectId;
  name: string;
  companyName: string;
  phone: string;
  email: string;
  address: string;
  contactPerson: string;
  notes: string;
  outstandingBalanceMinor: number;
  status: RecordStatus;
  createdAt: Date;
  updatedAt: Date;
}

const VendorSchema = new Schema<IVendor>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    companyName: { type: String, default: "", trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: "", lowercase: true, trim: true },
    address: { type: String, default: "", trim: true },
    contactPerson: { type: String, default: "", trim: true },
    notes: { type: String, default: "", trim: true },
    outstandingBalanceMinor: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
  },
  { timestamps: true }
);

VendorSchema.index({ organizationId: 1, name: 1 });

export const Vendor: Model<IVendor> =
  mongoose.models.Vendor || mongoose.model<IVendor>("Vendor", VendorSchema);
