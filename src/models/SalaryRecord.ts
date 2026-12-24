import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { SalaryPaymentStatus } from "@/types";

export interface ISalaryRecord extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  employeeId: Types.ObjectId;
  employeeName: string;
  employeeCode: string;
  designation: string;
  salaryPeriod: string; // YYYY-MM
  basicSalaryMinor: number;
  allowancesMinor: number;
  overtimeAmountMinor: number;
  approvedOvertimeHours: number;
  deductionsMinor: number;
  netPayableMinor: number;
  amountPaidMinor: number;
  remainingMinor: number;
  status: SalaryPaymentStatus;
  createdBy: Types.ObjectId | null;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const SalaryRecordSchema = new Schema<ISalaryRecord>(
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
    employeeCode: { type: String, required: true, trim: true },
    designation: { type: String, default: "", trim: true },
    salaryPeriod: { type: String, required: true, index: true },
    basicSalaryMinor: { type: Number, required: true, min: 0 },
    allowancesMinor: { type: Number, default: 0, min: 0 },
    overtimeAmountMinor: { type: Number, default: 0, min: 0 },
    approvedOvertimeHours: { type: Number, default: 0, min: 0 },
    deductionsMinor: { type: Number, default: 0, min: 0 },
    netPayableMinor: { type: Number, required: true, min: 0 },
    amountPaidMinor: { type: Number, default: 0, min: 0 },
    remainingMinor: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["PENDING", "PARTIALLY_PAID", "PAID"],
      default: "PENDING",
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

// Prevents duplicate salary records for the same employee and salary period
SalaryRecordSchema.index(
  { organizationId: 1, employeeId: 1, salaryPeriod: 1 },
  { unique: true }
);

export const SalaryRecord: Model<ISalaryRecord> =
  mongoose.models.SalaryRecord ||
  mongoose.model<ISalaryRecord>("SalaryRecord", SalaryRecordSchema);
