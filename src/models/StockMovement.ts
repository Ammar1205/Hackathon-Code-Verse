import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { StockMovementType } from "@/types";

export interface IStockMovement extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  productId: Types.ObjectId;
  productName: string;
  variationId: Types.ObjectId | null;
  variationName: string | null;
  sku: string;
  quantity: number;
  movementType: StockMovementType;
  previousQuantity: number;
  newQuantity: number;
  referenceType: string;
  referenceId: string | null;
  referenceNumber: string | null;
  performedBy: Types.ObjectId | null;
  performedByName: string;
  reason: string;
  createdAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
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
    productName: { type: String, required: true, trim: true },
    variationId: { type: Schema.Types.ObjectId, default: null },
    variationName: { type: String, default: null, trim: true },
    sku: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true },
    movementType: {
      type: String,
      enum: [
        "INITIAL_STOCK",
        "STOCK_ADDITION",
        "STOCK_REDUCTION",
        "STOCK_ADJUSTMENT",
        "SALE_DEDUCTION",
        "SALE_RETURN",
        "PURCHASE_RECEIPT",
        "INVENTORY_REQUEST_FULFILLMENT",
      ],
      required: true,
      index: true,
    },
    previousQuantity: { type: Number, required: true },
    newQuantity: { type: Number, required: true },
    referenceType: { type: String, default: "MANUAL", trim: true },
    referenceId: { type: String, default: null },
    referenceNumber: { type: String, default: null, trim: true },
    performedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    performedByName: { type: String, required: true, trim: true },
    reason: { type: String, default: "", trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

StockMovementSchema.index({ organizationId: 1, createdAt: -1 });
StockMovementSchema.index({ organizationId: 1, branchId: 1, createdAt: -1 });

export const StockMovement: Model<IStockMovement> =
  mongoose.models.StockMovement ||
  mongoose.model<IStockMovement>("StockMovement", StockMovementSchema);
