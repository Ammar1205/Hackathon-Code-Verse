import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { UserRole } from "@/types";

export interface IAuditLog extends Document {
  organizationId: Types.ObjectId | null;
  branchId: Types.ObjectId | null;
  actorId: Types.ObjectId | null;
  actorName: string;
  actorRole: UserRole | "SYSTEM";
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
      index: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      default: null,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    actorName: { type: String, required: true, trim: true },
    actorRole: {
      type: String,
      enum: ["SUPER_ADMIN", "ADMIN", "TEAM_MEMBER", "SYSTEM"],
      required: true,
    },
    action: { type: String, required: true, trim: true, index: true },
    entityType: { type: String, required: true, trim: true },
    entityId: { type: String, default: null },
    summary: { type: String, required: true, trim: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ organizationId: 1, createdAt: -1 });

export const AuditLog: Model<IAuditLog> =
  mongoose.models.AuditLog ||
  mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);
