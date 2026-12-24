import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { EmployeeStatus, EmploymentType } from "@/types";

export interface IEmployee extends Document {
  organizationId: Types.ObjectId;
  employeeCode: string;
  fullName: string;
  profilePictureUrl: string | null;
  // Sensitive personal fields (restricted to authorized HR administrators)
  fatherName: string;
  motherName: string;
  nationalId: string;
  gender: string;
  maritalStatus: string;
  dateOfBirth: Date | null;
  religion: string;
  nationality: string;
  // Contact
  phone: string;
  email: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  // Employment
  joiningDate: Date;
  departmentId: Types.ObjectId | null;
  designation: string;
  branchId: Types.ObjectId;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  basicSalaryMinor: number;
  notes: string;
  // Linked authentication account (strictly 1 active login max per employee)
  linkedUserId: Types.ObjectId | null;
  faceEnrolled: boolean;
  createdBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const EmployeeSchema = new Schema<IEmployee>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    employeeCode: { type: String, required: true, uppercase: true, trim: true },
    fullName: { type: String, required: true, trim: true },
    profilePictureUrl: { type: String, default: null },
    fatherName: { type: String, default: "", trim: true },
    motherName: { type: String, default: "", trim: true },
    nationalId: { type: String, default: "", trim: true },
    gender: { type: String, default: "", trim: true },
    maritalStatus: { type: String, default: "", trim: true },
    dateOfBirth: { type: Date, default: null },
    religion: { type: String, default: "", trim: true },
    nationality: { type: String, default: "", trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: "", lowercase: true, trim: true },
    address: { type: String, default: "", trim: true },
    emergencyContactName: { type: String, default: "", trim: true },
    emergencyContactPhone: { type: String, default: "", trim: true },
    emergencyContactRelation: { type: String, default: "", trim: true },
    joiningDate: { type: Date, required: true, default: Date.now },
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "Department",
      default: null,
    },
    designation: { type: String, required: true, trim: true },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      required: true,
      index: true,
    },
    employmentType: {
      type: String,
      enum: ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"],
      default: "FULL_TIME",
    },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE", "ON_LEAVE", "TERMINATED"],
      default: "ACTIVE",
      index: true,
    },
    basicSalaryMinor: { type: Number, required: true, default: 0, min: 0 },
    notes: { type: String, default: "", trim: true },
    linkedUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    faceEnrolled: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

EmployeeSchema.index({ organizationId: 1, employeeCode: 1 }, { unique: true });
EmployeeSchema.index(
  { organizationId: 1, linkedUserId: 1 },
  {
    unique: true,
    partialFilterExpression: { linkedUserId: { $type: "objectId" } },
  }
);

export const Employee: Model<IEmployee> =
  mongoose.models.Employee ||
  mongoose.model<IEmployee>("Employee", EmployeeSchema);
