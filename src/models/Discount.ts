import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { DiscountType, RecordStatus } from "@/types";

export interface IDiscount extends Document {
  organizationId: Types.ObjectId;
  name: string;
  type: DiscountType;
  value: number; // percentage (0-100) for PERCENTAGE, or major currency amount for FIXED
  startDate: Date | null;
  endDate: Date | null;
  minOrderAmountMinor: number;
  status: RecordStatus;
  createdBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const DiscountSchema = new Schema<IDiscount>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ["PERCENTAGE", "FIXED"],
      required: true,
    },
    value: { type: Number, required: true, min: 0 },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    minOrderAmountMinor: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

DiscountSchema.index({ organizationId: 1, name: 1 }, { unique: true });

export const Discount: Model<IDiscount> =
  mongoose.models.Discount ||
  mongoose.model<IDiscount>("Discount", DiscountSchema);
