import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

/**
 * Restricted biometric enrollment storage.
 * Stores AES-256-GCM encrypted numeric face descriptor vectors ONLY.
 * Raw camera frames are never persisted and templates are never exposed
 * through general employee APIs.
 */
export interface IBiometricEnrollment extends Document {
  organizationId: Types.ObjectId;
  employeeId: Types.ObjectId;
  consentGiven: boolean;
  consentAt: Date;
  encryptedTemplate: string;
  iv: string;
  authTag: string;
  algorithm: string;
  enrolledBy: Types.ObjectId | null;
  enrolledByName: string;
  createdAt: Date;
  updatedAt: Date;
}

const BiometricEnrollmentSchema = new Schema<IBiometricEnrollment>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    employeeId: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
      unique: true,
      index: true,
    },
    consentGiven: { type: Boolean, required: true },
    consentAt: { type: Date, required: true, default: Date.now },
    encryptedTemplate: { type: String, required: true, select: false },
    iv: { type: String, required: true, select: false },
    authTag: { type: String, required: true, select: false },
    algorithm: { type: String, default: "ozorko-local-face-v1" },
    enrolledBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    enrolledByName: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

export const BiometricEnrollment: Model<IBiometricEnrollment> =
  mongoose.models.BiometricEnrollment ||
  mongoose.model<IBiometricEnrollment>(
    "BiometricEnrollment",
    BiometricEnrollmentSchema
  );
