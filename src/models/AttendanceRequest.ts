import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { ApprovalStatus, AttendanceRequestType } from "@/types";

export interface IAttendanceRequest extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  requestNumber: string;
  employeeId: Types.ObjectId;
  employeeName: string;
  requestType: AttendanceRequestType;
  date: string; // YYYY-MM-DD
  requestedTime: string; // HH:mm optional for check-in/out/correction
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

const AttendanceRequestSchema = new Schema<IAttendanceRequest>(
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
    requestType: {
      type: String,
      enum: [
        "ATTENDANCE_CORRECTION",
        "MISSING_CHECK_IN",
        "MISSING_CHECK_OUT",
        "LEAVE_REQUEST",
      ],
      required: true,
    },
    date: { type: String, required: true },
    requestedTime: { type: String, default: "", trim: true },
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

AttendanceRequestSchema.index(
  { organizationId: 1, requestNumber: 1 },
  { unique: true }
);

export const AttendanceRequest: Model<IAttendanceRequest> =
  mongoose.models.AttendanceRequest ||
  mongoose.model<IAttendanceRequest>(
    "AttendanceRequest",
    AttendanceRequestSchema
  );
