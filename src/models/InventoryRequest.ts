import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type {
  InventoryRequestPriority,
  InventoryRequestStatus,
} from "@/types";

export interface IInventoryRequest extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  requestNumber: string;
  productId: Types.ObjectId | null;
  productName: string;
  variationId: Types.ObjectId | null;
  variationName: string | null;
  requestedQuantity: number;
  receivedQuantity: number | null;
  unitId: Types.ObjectId | null;
  unitName: string;
  reason: string;
  priority: InventoryRequestPriority;
  preferredVendorId: Types.ObjectId | null;
  requestedBy: Types.ObjectId;
  requestedByName: string;
  status: InventoryRequestStatus;
  adminRemarks: string;
  reviewedBy: Types.ObjectId | null;
  reviewedByName: string | null;
  reviewedAt: Date | null;
  fulfilledBy: Types.ObjectId | null;
  fulfilledByName: string | null;
  fulfilledAt: Date | null;
  stockMovementId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryRequestSchema = new Schema<IInventoryRequest>(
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
    requestNumber: { type: String, required: true, trim: true },
    productId: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      default: null,
    },
    productName: { type: String, required: true, trim: true },
    variationId: { type: Schema.Types.ObjectId, default: null },
    variationName: { type: String, default: null, trim: true },
    requestedQuantity: { type: Number, required: true, min: 1 },
    receivedQuantity: { type: Number, default: null, min: 0 },
    unitId: {
      type: Schema.Types.ObjectId,
      ref: "ProductUnit",
      default: null,
    },
    unitName: { type: String, default: "Unit", trim: true },
    reason: { type: String, required: true, trim: true },
    priority: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "URGENT"],
      default: "MEDIUM",
    },
    preferredVendorId: {
      type: Schema.Types.ObjectId,
      ref: "Vendor",
      default: null,
    },
    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    requestedByName: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED", "FULFILLED"],
      default: "PENDING",
      index: true,
    },
    adminRemarks: { type: String, default: "", trim: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedByName: { type: String, default: null, trim: true },
    reviewedAt: { type: Date, default: null },
    fulfilledBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    fulfilledByName: { type: String, default: null, trim: true },
    fulfilledAt: { type: Date, default: null },
    stockMovementId: {
      type: Schema.Types.ObjectId,
      ref: "StockMovement",
      default: null,
    },
  },
  { timestamps: true }
);

InventoryRequestSchema.index(
  { organizationId: 1, requestNumber: 1 },
  { unique: true }
);

export const InventoryRequest: Model<IInventoryRequest> =
  mongoose.models.InventoryRequest ||
  mongoose.model<IInventoryRequest>("InventoryRequest", InventoryRequestSchema);
