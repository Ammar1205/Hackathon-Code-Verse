import mongoose, { Schema, type Document, type Model } from "mongoose";
import {
  defaultOrderTypesForBusiness,
  type AttendanceConfig,
  type BusinessType,
  type OrderType,
  type RecordStatus,
} from "@/types";

export interface IOrganization extends Document {
  name: string;
  slug: string;
  businessType: BusinessType;
  ownerName: string;
  email: string;
  phone: string;
  address: string;
  logoUrl: string | null;
  currency: string;
  timezone: string;
  status: RecordStatus;
  isDemo: boolean;
  allowedOrderTypes: OrderType[];
  attendanceConfig: AttendanceConfig;
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationSchema = new Schema<IOrganization>(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    businessType: {
      type: String,
      enum: [
        "RESTAURANT",
        "RETAIL",
        "GENERAL_STORE",
        "WHOLESALE",
        "INSTALLMENT",
        "OTHER",
      ],
      required: true,
      default: "RETAIL",
    },
    ownerName: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, default: "", trim: true },
    logoUrl: { type: String, default: null },
    currency: { type: String, default: "PKR", uppercase: true, trim: true },
    timezone: { type: String, default: "Asia/Karachi", trim: true },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
    isDemo: { type: Boolean, default: false, index: true },
    allowedOrderTypes: {
      type: [String],
      enum: ["DINE_IN", "TAKE_AWAY", "FOODPANDA_DELIVERY", "GENERAL_SALE"],
      default: function (this: { businessType?: BusinessType } | null | undefined) {
        return defaultOrderTypesForBusiness(this?.businessType || "RETAIL");
      },
    },
    attendanceConfig: {
      workStartTime: { type: String, default: "09:00" },
      workEndTime: { type: String, default: "18:00" },
      lateThresholdMinutes: { type: Number, default: 15, min: 0, max: 180 },
    },
  },
  { timestamps: true }
);

export const Organization: Model<IOrganization> =
  mongoose.models.Organization ||
  mongoose.model<IOrganization>("Organization", OrganizationSchema);
