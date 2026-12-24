import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { ModuleId } from "@/types";

export interface IOrganizationModule extends Document {
  organizationId: Types.ObjectId;
  moduleId: ModuleId;
  enabled: boolean;
  enabledAt: Date | null;
  updatedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationModuleSchema = new Schema<IOrganizationModule>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    moduleId: {
      type: String,
      required: true,
      trim: true,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
    enabledAt: {
      type: Date,
      default: Date.now,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

OrganizationModuleSchema.index(
  { organizationId: 1, moduleId: 1 },
  { unique: true }
);

export const OrganizationModule: Model<IOrganizationModule> =
  mongoose.models.OrganizationModule ||
  mongoose.model<IOrganizationModule>(
    "OrganizationModule",
    OrganizationModuleSchema
  );
