import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { RecordStatus, UserRole } from "@/types";

export interface IUser extends Document {
  name: string;
  username: string;
  email?: string;
  passwordHash: string;
  role: UserRole;
  organizationId: Types.ObjectId | null;
  branchIds: Types.ObjectId[];
  employeeRefId: string | null;
  status: RecordStatus;
  tokenVersion: number;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      sparse: true,
      unique: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ["SUPER_ADMIN", "ADMIN", "TEAM_MEMBER"],
      required: true,
      index: true,
    },
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
      index: true,
    },
    branchIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "Branch" }],
      default: [],
    },
    // Reference prepared for the upcoming HR/Employee module
    employeeRefId: {
      type: String,
      default: null,
      trim: true,
    },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

export const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", UserSchema);
