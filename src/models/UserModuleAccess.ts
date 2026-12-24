import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { ModuleId } from "@/types";

export interface IUserModuleAccess extends Document {
  organizationId: Types.ObjectId;
  userId: Types.ObjectId;
  moduleId: ModuleId;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  assignedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserModuleAccessSchema = new Schema<IUserModuleAccess>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    moduleId: {
      type: String,
      required: true,
      trim: true,
    },
    canView: { type: Boolean, default: true },
    canCreate: { type: Boolean, default: false },
    canEdit: { type: Boolean, default: false },
    canDelete: { type: Boolean, default: false },
    canApprove: { type: Boolean, default: false },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

UserModuleAccessSchema.index(
  { organizationId: 1, userId: 1, moduleId: 1 },
  { unique: true }
);

export const UserModuleAccess: Model<IUserModuleAccess> =
  mongoose.models.UserModuleAccess ||
  mongoose.model<IUserModuleAccess>("UserModuleAccess", UserModuleAccessSchema);
