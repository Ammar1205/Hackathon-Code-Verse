import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { RecordStatus } from "@/types";

export interface IProductCategory extends Document {
  organizationId: Types.ObjectId;
  name: string;
  description: string;
  imageUrl: string | null;
  status: RecordStatus;
  createdAt: Date;
  updatedAt: Date;
}

const ProductCategorySchema = new Schema<IProductCategory>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    imageUrl: { type: String, default: null },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
  },
  { timestamps: true }
);

ProductCategorySchema.index({ organizationId: 1, name: 1 }, { unique: true });

export const ProductCategory: Model<IProductCategory> =
  mongoose.models.ProductCategory ||
  mongoose.model<IProductCategory>("ProductCategory", ProductCategorySchema);
