import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";

export interface IBranchStock extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  productId: Types.ObjectId;
  variationId: Types.ObjectId | null;
  quantity: number;
  minStockLevel: number;
  updatedAt: Date;
  createdAt: Date;
}

const BranchStockSchema = new Schema<IBranchStock>(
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
      required: true,
      index: true,
    },
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
      index: true,
    },
    variationId: {
      type: Schema.Types.ObjectId,
      default: null,
    },
    quantity: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    minStockLevel: {
      type: Number,
      default: 5,
      min: 0,
    },
  },
  { timestamps: true }
);

BranchStockSchema.index(
  { organizationId: 1, branchId: 1, productId: 1, variationId: 1 },
  { unique: true }
);

export const BranchStock: Model<IBranchStock> =
  mongoose.models.BranchStock ||
  mongoose.model<IBranchStock>("BranchStock", BranchStockSchema);
