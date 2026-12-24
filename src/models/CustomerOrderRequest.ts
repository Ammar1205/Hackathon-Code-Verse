import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import {
  OrderLineSnapshotSchema,
  type IOrderLineSnapshot,
} from "./OrderDraft";
import type { CustomerOrderRequestStatus } from "@/types";

export interface ICustomerOrderRequest extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  referenceNumber: string;
  idempotencyKey: string | null;
  tableId: Types.ObjectId | null;
  tableNumber: string | null;
  items: IOrderLineSnapshot[];
  subtotalMinor: number;
  customerNotes: string;
  status: CustomerOrderRequestStatus;
  targetDraftId: Types.ObjectId | null;
  reviewedBy: Types.ObjectId | null;
  reviewedByName: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerOrderRequestSchema = new Schema<ICustomerOrderRequest>(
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
    referenceNumber: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, default: null, trim: true },
    tableId: { type: Schema.Types.ObjectId, ref: "Table", default: null },
    tableNumber: { type: String, default: null, trim: true },
    items: { type: [OrderLineSnapshotSchema], required: true },
    subtotalMinor: { type: Number, required: true, min: 0 },
    customerNotes: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["PENDING_REVIEW", "ACCEPTED", "REJECTED"],
      default: "PENDING_REVIEW",
      index: true,
    },
    targetDraftId: {
      type: Schema.Types.ObjectId,
      ref: "OrderDraft",
      default: null,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedByName: { type: String, default: null, trim: true },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

CustomerOrderRequestSchema.index(
  { organizationId: 1, referenceNumber: 1 },
  { unique: true }
);
CustomerOrderRequestSchema.index(
  { organizationId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  }
);

export const CustomerOrderRequest: Model<ICustomerOrderRequest> =
  mongoose.models.CustomerOrderRequest ||
  mongoose.model<ICustomerOrderRequest>(
    "CustomerOrderRequest",
    CustomerOrderRequestSchema
  );
