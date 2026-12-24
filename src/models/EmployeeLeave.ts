import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IEmployeeLeave extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  employeeId: Types.ObjectId;
  employeeName: string;
  leaveDate: string; // YYYY-MM-DD
  leaveType: string;
  reason: string;
  sourceRequestId: Types.ObjectId | null;
  approvedBy: Types.ObjectId | null;
  approvedByName: string;
  createdAt: Date;
}

const EmployeeLeaveSchema = new Schema<IEmployeeLeave>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    employeeName: { type: String, required: true, trim: true },
    leaveDate: { type: String, required: true, index: true },
    leaveType: { type: String, default: "Annual / Casual", trim: true },
    reason: { type: String, default: "", trim: true },
    sourceRequestId: {
      type: Schema.Types.ObjectId,
      ref: "AttendanceRequest",
      default: null,
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    approvedByName: { type: String, required: true, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

EmployeeLeaveSchema.index(
  { organizationId: 1, employeeId: 1, leaveDate: 1 },
  { unique: true }
);

export const EmployeeLeave: Model<IEmployeeLeave> =
  mongoose.models.EmployeeLeave ||
  mongoose.model<IEmployeeLeave>("EmployeeLeave", EmployeeLeaveSchema);
