import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { OrderDraftStatus, OrderType } from "@/types";

export interface IOrderLineSnapshot {
  productId: Types.ObjectId;
  productName: string;
  variationId: Types.ObjectId | null;
  variationName: string | null;
  sku: string;
  categoryId: Types.ObjectId | null;
  categoryName: string;
  unitSymbol: string;
  quantity: number;
  unitPriceMinor: number;
  purchasePriceMinor: number;
  lineTotalMinor: number;
}

export interface IOrderDraft extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  shiftId: Types.ObjectId | null;
  draftNumber: string;
  tableId: Types.ObjectId | null;
  tableNumber: string | null;
  orderType: OrderType;
  source: "POS" | "QR_MENU";
  items: IOrderLineSnapshot[];
  discountId: Types.ObjectId | null;
  discountName: string | null;
  subtotalMinor: number;
  discountAmountMinor: number;
  totalMinor: number;
  notes: string;
  status: OrderDraftStatus;
  finalizedOrderId: Types.ObjectId | null;
  createdBy: Types.ObjectId | null;
  createdByName: string;
  createdAt: Date;
  updatedAt: Date;
}

export const OrderLineSnapshotSchema = new Schema<IOrderLineSnapshot>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true, trim: true },
    variationId: { type: Schema.Types.ObjectId, default: null },
    variationName: { type: String, default: null, trim: true },
    sku: { type: String, required: true, trim: true },
    categoryId: { type: Schema.Types.ObjectId, default: null },
    categoryName: { type: String, default: "", trim: true },
    unitSymbol: { type: String, default: "pcs", trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPriceMinor: { type: Number, required: true, min: 0 },
    purchasePriceMinor: { type: Number, default: 0, min: 0 },
    lineTotalMinor: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const OrderDraftSchema = new Schema<IOrderDraft>(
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
    shiftId: {
      type: Schema.Types.ObjectId,
      ref: "Shift",
      default: null,
      index: true,
    },
    draftNumber: { type: String, required: true, trim: true },
    tableId: {
      type: Schema.Types.ObjectId,
      ref: "Table",
      default: null,
      index: true,
    },
    tableNumber: { type: String, default: null, trim: true },
    orderType: {
      type: String,
      enum: ["DINE_IN", "TAKE_AWAY", "FOODPANDA_DELIVERY", "GENERAL_SALE"],
      required: true,
      default: "GENERAL_SALE",
    },
    source: {
      type: String,
      enum: ["POS", "QR_MENU"],
      default: "POS",
    },
    items: { type: [OrderLineSnapshotSchema], required: true },
    discountId: { type: Schema.Types.ObjectId, ref: "Discount", default: null },
    discountName: { type: String, default: null, trim: true },
    subtotalMinor: { type: Number, required: true, min: 0 },
    discountAmountMinor: { type: Number, default: 0, min: 0 },
    totalMinor: { type: Number, required: true, min: 0 },
    notes: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["ACTIVE", "FINALIZED", "CANCELLED"],
      default: "ACTIVE",
      index: true,
    },
    finalizedOrderId: {
      type: Schema.Types.ObjectId,
      ref: "Order",
      default: null,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    createdByName: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

OrderDraftSchema.index({ organizationId: 1, draftNumber: 1 }, { unique: true });
// Prevents two conflicting active drafts from being assigned to the same table
OrderDraftSchema.index(
  { organizationId: 1, tableId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: "ACTIVE",
      tableId: { $type: "objectId" },
    },
  }
);

export const OrderDraft: Model<IOrderDraft> =
  mongoose.models.OrderDraft ||
  mongoose.model<IOrderDraft>("OrderDraft", OrderDraftSchema);
