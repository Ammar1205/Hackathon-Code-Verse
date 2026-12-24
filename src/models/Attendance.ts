import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { AttendanceMethod, AttendanceStatus } from "@/types";

export interface IAttendance extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  employeeId: Types.ObjectId;
  employeeName: string;
  employeeCode: string;
  attendanceDate: string; // YYYY-MM-DD in organization timezone
  checkInAt: Date | null;
  checkOutAt: Date | null;
  totalWorkingMinutes: number;
  status: AttendanceStatus;
  method: AttendanceMethod;
  recordedBy: Types.ObjectId | null;
  recordedByName: string;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceSchema = new Schema<IAttendance>(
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
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      index: true,
    },
    employeeName: { type: String, required: true, trim: true },
    employeeCode: { type: String, required: true, trim: true },
    attendanceDate: { type: String, required: true, index: true },
    checkInAt: { type: Date, default: null },
    checkOutAt: { type: Date, default: null },
    totalWorkingMinutes: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["PRESENT", "ABSENT", "LATE", "ON_LEAVE", "HALF_DAY"],
      default: "PRESENT",
      index: true,
    },
    method: {
      type: String,
      enum: ["CAMERA_VERIFIED", "MANUAL"],
      default: "MANUAL",
    },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    recordedByName: { type: String, required: true, trim: true },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

AttendanceSchema.index(
  { organizationId: 1, employeeId: 1, attendanceDate: 1 },
  { unique: true }
);

export const Attendance: Model<IAttendance> =
  mongoose.models.Attendance ||
  mongoose.model<IAttendance>("Attendance", AttendanceSchema);
