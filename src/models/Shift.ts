import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { ShiftStatus } from "@/types";

export interface IShiftClosingReport {
  totalSalesMinor: number;
  totalOrders: number;
  cashSalesMinor: number;
  cardSalesMinor: number;
  creditSalesMinor: number;
  emiSalesMinor: number;
  totalDiscountsMinor: number;
  averageOrderValueMinor: number;
  carriedForwardDraftCount: number;
}

export interface IShift extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  shiftNumber: string;
  status: ShiftStatus;
  openedBy: Types.ObjectId;
  openedByName: string;
  openedAt: Date;
  openingCashMinor: number;
  openingNotes: string;
  closedBy: Types.ObjectId | null;
  closedByName: string | null;
  closedAt: Date | null;
  closingNotes: string;
  expectedCashMinor: number;
  actualCountedCashMinor: number | null;
  cashDifferenceMinor: number | null;
  closingReport: IShiftClosingReport | null;
  // Running totals updated atomically when orders finalize
  runningSalesMinor: number;
  runningOrdersCount: number;
  runningCashSalesMinor: number;
  runningCardSalesMinor: number;
  runningCreditSalesMinor: number;
  runningEmiSalesMinor: number;
  runningDiscountsMinor: number;
  createdAt: Date;
  updatedAt: Date;
}

const ShiftClosingReportSchema = new Schema<IShiftClosingReport>(
  {
    totalSalesMinor: { type: Number, required: true },
    totalOrders: { type: Number, required: true },
    cashSalesMinor: { type: Number, required: true },
    cardSalesMinor: { type: Number, required: true },
    creditSalesMinor: { type: Number, required: true },
    emiSalesMinor: { type: Number, required: true },
    totalDiscountsMinor: { type: Number, required: true },
    averageOrderValueMinor: { type: Number, required: true },
    carriedForwardDraftCount: { type: Number, default: 0 },
  },
  { _id: false }
);

const ShiftSchema = new Schema<IShift>(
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
    shiftNumber: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["OPEN", "CLOSED"],
      default: "OPEN",
      index: true,
    },
    openedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    openedByName: { type: String, required: true, trim: true },
    openedAt: { type: Date, required: true, default: Date.now },
    openingCashMinor: { type: Number, required: true, min: 0, default: 0 },
    openingNotes: { type: String, default: "", trim: true },
    closedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    closedByName: { type: String, default: null, trim: true },
    closedAt: { type: Date, default: null },
    closingNotes: { type: String, default: "", trim: true },
    expectedCashMinor: { type: Number, default: 0 },
    actualCountedCashMinor: { type: Number, default: null },
    cashDifferenceMinor: { type: Number, default: null },
    closingReport: { type: ShiftClosingReportSchema, default: null },
    runningSalesMinor: { type: Number, default: 0 },
    runningOrdersCount: { type: Number, default: 0 },
    runningCashSalesMinor: { type: Number, default: 0 },
    runningCardSalesMinor: { type: Number, default: 0 },
    runningCreditSalesMinor: { type: Number, default: 0 },
    runningEmiSalesMinor: { type: Number, default: 0 },
    runningDiscountsMinor: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Guarantees at most ONE active OPEN shift per branch per organization
ShiftSchema.index(
  { organizationId: 1, branchId: 1 },
  { unique: true, partialFilterExpression: { status: "OPEN" } }
);
ShiftSchema.index({ organizationId: 1, shiftNumber: 1 }, { unique: true });

export const Shift: Model<IShift> =
  mongoose.models.Shift || mongoose.model<IShift>("Shift", ShiftSchema);
