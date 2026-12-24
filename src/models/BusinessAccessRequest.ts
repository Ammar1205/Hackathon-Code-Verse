import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { AccessRequestStatus, BusinessType, ModuleId } from "@/types";

export interface IBusinessAccessRequest extends Document {
  businessName: string;
  contactName: string;
  email: string;
  phone: string;
  businessType: BusinessType;
  branchCount: number;
  interestedModules: ModuleId[];
  notes: string;
  status: AccessRequestStatus;
  reviewedBy: Types.ObjectId | null;
  reviewedAt: Date | null;
  convertedOrganizationId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const BusinessAccessRequestSchema = new Schema<IBusinessAccessRequest>(
  {
    businessName: { type: String, required: true, trim: true },
    contactName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    businessType: {
      type: String,
      enum: [
        "RESTAURANT",
        "RETAIL",
        "GENERAL_STORE",
        "WHOLESALE",
        "INSTALLMENT",
        "OTHER",
      ],
      required: true,
      default: "RETAIL",
    },
    branchCount: { type: Number, default: 1, min: 1 },
    interestedModules: { type: [String], default: [] },
    notes: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["PENDING", "CONTACTED", "APPROVED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: { type: Date, default: null },
    convertedOrganizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
    },
  },
  { timestamps: true }
);

export const BusinessAccessRequest: Model<IBusinessAccessRequest> =
  mongoose.models.BusinessAccessRequest ||
  mongoose.model<IBusinessAccessRequest>(
    "BusinessAccessRequest",
    BusinessAccessRequestSchema
  );
