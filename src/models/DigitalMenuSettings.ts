import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IDigitalMenuSettings extends Document {
  organizationId: Types.ObjectId;
  enabled: boolean;
  publicSlug: string;
  tagline: string;
  welcomeMessage: string;
  visibleCategoryIds: Types.ObjectId[];
  visibleProductIds: Types.ObjectId[];
  showOutOfStock: boolean;
  allowCustomerNotes: boolean;
  defaultBranchId: Types.ObjectId | null;
  updatedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const DigitalMenuSettingsSchema = new Schema<IDigitalMenuSettings>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      unique: true,
      index: true,
    },
    enabled: { type: Boolean, default: false },
    publicSlug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    tagline: { type: String, default: "", trim: true },
    welcomeMessage: {
      type: String,
      default: "Browse our menu and send your order directly to our staff.",
      trim: true,
    },
    visibleCategoryIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "ProductCategory" }],
      default: [],
    },
    visibleProductIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "Product" }],
      default: [],
    },
    showOutOfStock: { type: Boolean, default: true },
    allowCustomerNotes: { type: Boolean, default: true },
    defaultBranchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      default: null,
    },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

export const DigitalMenuSettings: Model<IDigitalMenuSettings> =
  mongoose.models.DigitalMenuSettings ||
  mongoose.model<IDigitalMenuSettings>(
    "DigitalMenuSettings",
    DigitalMenuSettingsSchema
  );
