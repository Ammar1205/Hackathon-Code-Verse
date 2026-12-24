import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { RecordStatus } from "@/types";

export interface IProductVariation {
  _id: Types.ObjectId;
  name: string;
  sku: string;
  unitId: Types.ObjectId | null;
  purchasePriceMinor: number;
  salePriceMinor: number;
  minStockLevel: number;
  imageUrl: string | null;
  status: RecordStatus;
  conversionFactor?: number | null;
  baseUnitId?: Types.ObjectId | null;
}

export interface IProduct extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId | null;
  sku: string;
  name: string;
  categoryId: Types.ObjectId;
  unitId: Types.ObjectId;
  description: string;
  imageUrl: string | null;
  hasVariations: boolean;
  purchasePriceMinor: number;
  salePriceMinor: number;
  minStockLevel: number;
  variations: IProductVariation[];
  status: RecordStatus;
  createdBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ProductVariationSchema = new Schema<IProductVariation>(
  {
    name: { type: String, required: true, trim: true },
    sku: { type: String, required: true, uppercase: true, trim: true },
    unitId: { type: Schema.Types.ObjectId, ref: "ProductUnit", default: null },
    purchasePriceMinor: { type: Number, required: true, min: 0 },
    salePriceMinor: { type: Number, required: true, min: 0 },
    minStockLevel: { type: Number, default: 5, min: 0 },
    imageUrl: { type: String, default: null },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
    },
    conversionFactor: { type: Number, default: null, min: 1 },
    baseUnitId: { type: Schema.Types.ObjectId, ref: "ProductUnit", default: null },
  },
  { _id: true }
);

const ProductSchema = new Schema<IProduct>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: "Branch",
      default: null,
      index: true,
    },
    sku: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: "ProductCategory",
      required: true,
      index: true,
    },
    unitId: {
      type: Schema.Types.ObjectId,
      ref: "ProductUnit",
      required: true,
    },
    description: { type: String, default: "", trim: true },
    imageUrl: { type: String, default: null },
    hasVariations: { type: Boolean, default: false },
    purchasePriceMinor: { type: Number, required: true, min: 0, default: 0 },
    salePriceMinor: { type: Number, required: true, min: 0, default: 0 },
    minStockLevel: { type: Number, default: 5, min: 0 },
    variations: { type: [ProductVariationSchema], default: [] },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

ProductSchema.index({ organizationId: 1, sku: 1 }, { unique: true });
ProductSchema.index({ organizationId: 1, "variations.sku": 1 });
ProductSchema.index({ organizationId: 1, name: 1 });

export const Product: Model<IProduct> =
  mongoose.models.Product || mongoose.model<IProduct>("Product", ProductSchema);
