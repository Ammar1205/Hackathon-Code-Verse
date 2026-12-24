import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { ApprovalStatus } from "@/types";

export interface IOvertimeRequest extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  requestNumber: string;
  employeeId: Types.ObjectId;
  employeeName: string;
  date: string; // YYYY-MM-DD
  requestedHours: number;
  approvedHours: number | null;
  reason: string;
  attachmentUrl: string | null;
  status: ApprovalStatus;
  submittedBy: Types.ObjectId;
  submittedByName: string;
  reviewedBy: Types.ObjectId | null;
  reviewedByName: string | null;
  reviewRemarks: string;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const OvertimeRequestSchema = new Schema<IOvertimeRequest>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    requestNumber: { type: String, required: true, trim: true },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    employeeName: { type: String, required: true, trim: true },
    date: { type: String, required: true },
    requestedHours: { type: Number, required: true, min: 0.5, max: 24 },
    approvedHours: { type: Number, default: null, min: 0, max: 24 },
    reason: { type: String, required: true, trim: true },
    attachmentUrl: { type: String, default: null },
    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    submittedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    submittedByName: { type: String, required: true, trim: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedByName: { type: String, default: null, trim: true },
    reviewRemarks: { type: String, default: "", trim: true },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

OvertimeRequestSchema.index(
  { organizationId: 1, requestNumber: 1 },
  { unique: true }
);

export const OvertimeRequest: Model<IOvertimeRequest> =
  mongoose.models.OvertimeRequest ||
  mongoose.model<IOvertimeRequest>("OvertimeRequest", OvertimeRequestSchema);
