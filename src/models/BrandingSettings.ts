import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import { DEFAULT_BRANDING } from "@/config/theme";

export interface IBrandingSettings extends Document {
  organizationId: Types.ObjectId;
  useCustomTheme: boolean;
  logoUrl: string | null;
  primaryColor: string;
  primaryDarkColor: string;
  secondaryColor: string;
  softAccentColor: string;
  extractedColors: string[];
  updatedBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const BrandingSettingsSchema = new Schema<IBrandingSettings>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      unique: true,
      index: true,
    },
    useCustomTheme: { type: Boolean, default: false },
    logoUrl: { type: String, default: null },
    primaryColor: { type: String, default: DEFAULT_BRANDING.primaryColor },
    primaryDarkColor: {
      type: String,
      default: DEFAULT_BRANDING.primaryDarkColor,
    },
    secondaryColor: { type: String, default: DEFAULT_BRANDING.secondaryColor },
    softAccentColor: {
      type: String,
      default: DEFAULT_BRANDING.softAccentColor,
    },
    extractedColors: { type: [String], default: [] },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

export const BrandingSettings: Model<IBrandingSettings> =
  mongoose.models.BrandingSettings ||
  mongoose.model<IBrandingSettings>("BrandingSettings", BrandingSettingsSchema);
