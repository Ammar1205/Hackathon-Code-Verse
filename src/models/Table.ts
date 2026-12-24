import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { RecordStatus, TableOccupancyStatus } from "@/types";

export interface ITable extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  tableNumber: string;
  name: string;
  capacity: number;
  status: RecordStatus;
  occupancyStatus: TableOccupancyStatus;
  activeDraftId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const TableSchema = new Schema<ITable>(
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
    tableNumber: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    capacity: { type: Number, required: true, min: 1, default: 4 },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
    occupancyStatus: {
      type: String,
      enum: ["AVAILABLE", "OCCUPIED"],
      default: "AVAILABLE",
      index: true,
    },
    activeDraftId: {
      type: Schema.Types.ObjectId,
      ref: "OrderDraft",
      default: null,
    },
  },
  { timestamps: true }
);

TableSchema.index(
  { organizationId: 1, branchId: 1, tableNumber: 1 },
  { unique: true }
);

export const Table: Model<ITable> =
  mongoose.models.Table || mongoose.model<ITable>("Table", TableSchema);
