import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import {
  OrderLineSnapshotSchema,
  type IOrderLineSnapshot,
} from "./OrderDraft";
import type { OrderStatus, OrderType, PaymentMethod } from "@/types";

export interface IOrder extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  shiftId: Types.ObjectId;
  orderNumber: string;
  idempotencyKey: string | null;
  orderType: OrderType;
  tableId: Types.ObjectId | null;
  tableNumber: string | null;
  customerId: Types.ObjectId | null;
  customerName: string | null;
  items: IOrderLineSnapshot[];
  itemCount: number;
  discountId: Types.ObjectId | null;
  discountName: string | null;
  subtotalMinor: number;
  discountAmountMinor: number;
  totalMinor: number;
  paymentMethod: PaymentMethod;
  cashReceivedMinor: number | null;
  changeAmountMinor: number | null;
  status: OrderStatus;
  linkedDraftId: Types.ObjectId | null;
  cashierId: Types.ObjectId;
  cashierName: string;
  notes: string;
  refundedAt?: Date | null;
  refundReason?: string;
  refundMethod?: "CASH" | "CARD" | "CREDIT_REVERSAL" | null;
  restockedOnRefund?: boolean;
  refundedBy?: Types.ObjectId | null;
  refundedByName?: string;
  createdAt: Date;
  updatedAt: Date;
}

const OrderSchema = new Schema<IOrder>(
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
      required: true,
      index: true,
    },
    orderNumber: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, default: null, trim: true },
    orderType: {
      type: String,
      enum: ["DINE_IN", "TAKE_AWAY", "FOODPANDA_DELIVERY", "GENERAL_SALE"],
      required: true,
    },
    tableId: { type: Schema.Types.ObjectId, ref: "Table", default: null },
    tableNumber: { type: String, default: null, trim: true },
    customerId: { type: Schema.Types.ObjectId, default: null },
    customerName: { type: String, default: null, trim: true },
    items: { type: [OrderLineSnapshotSchema], required: true },
    itemCount: { type: Number, required: true, min: 1 },
    discountId: { type: Schema.Types.ObjectId, ref: "Discount", default: null },
    discountName: { type: String, default: null, trim: true },
    subtotalMinor: { type: Number, required: true, min: 0 },
    discountAmountMinor: { type: Number, default: 0, min: 0 },
    totalMinor: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ["CASH", "CARD", "CREDIT", "EMI"],
      required: true,
    },
    cashReceivedMinor: { type: Number, default: null },
    changeAmountMinor: { type: Number, default: null },
    status: {
      type: String,
      enum: ["COMPLETED", "VOIDED", "REFUNDED"],
      default: "COMPLETED",
      index: true,
    },
    linkedDraftId: {
      type: Schema.Types.ObjectId,
      ref: "OrderDraft",
      default: null,
    },
    cashierId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    cashierName: { type: String, required: true, trim: true },
    notes: { type: String, default: "", trim: true },
    refundedAt: { type: Date, default: null },
    refundReason: { type: String, default: "", trim: true },
    refundMethod: {
      type: String,
      enum: ["CASH", "CARD", "CREDIT_REVERSAL", null],
      default: null,
    },
    restockedOnRefund: { type: Boolean, default: false },
    refundedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    refundedByName: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

OrderSchema.index({ organizationId: 1, orderNumber: 1 }, { unique: true });
OrderSchema.index(
  { organizationId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  }
);
OrderSchema.index({ organizationId: 1, createdAt: -1 });
OrderSchema.index({ organizationId: 1, branchId: 1, createdAt: -1 });

export const Order: Model<IOrder> =
  mongoose.models.Order || mongoose.model<IOrder>("Order", OrderSchema);
