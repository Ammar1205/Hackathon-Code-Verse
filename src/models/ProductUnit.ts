import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { RecordStatus } from "@/types";

export interface IProductUnit extends Document {
  organizationId: Types.ObjectId;
  name: string;
  symbol: string;
  description: string;
  status: RecordStatus;
  createdAt: Date;
  updatedAt: Date;
}

const ProductUnitSchema = new Schema<IProductUnit>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    symbol: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
    },
  },
  { timestamps: true }
);

ProductUnitSchema.index({ organizationId: 1, name: 1 }, { unique: true });

export const ProductUnit: Model<IProductUnit> =
  mongoose.models.ProductUnit ||
  mongoose.model<IProductUnit>("ProductUnit", ProductUnitSchema);
