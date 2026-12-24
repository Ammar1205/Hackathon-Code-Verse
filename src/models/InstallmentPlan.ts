import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type {
  InstallmentFrequency,
  InstallmentPlanStatus,
  ScheduledInstallmentStatus,
} from "@/types";

export interface IScheduledInstallment {
  installmentNumber: number;
  dueDate: Date;
  amountDueMinor: number;
  amountPaidMinor: number;
  remainingMinor: number;
  status: ScheduledInstallmentStatus;
  paymentDate: Date | null;
}

export interface IInstallmentPlan extends Document {
  organizationId: Types.ObjectId;
  branchId: Types.ObjectId;
  planNumber: string;
  customerId: Types.ObjectId;
  customerName: string;
  orderId: Types.ObjectId | null;
  orderNumber: string | null;
  productSummary: string;
  totalSaleMinor: number;
  downPaymentMinor: number;
  remainingMinor: number;
  numberOfInstallments: number;
  frequency: InstallmentFrequency;
  firstDueDate: Date;
  schedule: IScheduledInstallment[];
  amountPaidMinor: number;
  outstandingMinor: number;
  status: InstallmentPlanStatus;
  createdBy: Types.ObjectId | null;
  createdByName: string;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const ScheduledInstallmentSchema = new Schema<IScheduledInstallment>(
  {
    installmentNumber: { type: Number, required: true, min: 1 },
    dueDate: { type: Date, required: true },
    amountDueMinor: { type: Number, required: true, min: 0 },
    amountPaidMinor: { type: Number, default: 0, min: 0 },
    remainingMinor: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["PENDING", "PARTIALLY_PAID", "PAID", "OVERDUE"],
      default: "PENDING",
    },
    paymentDate: { type: Date, default: null },
  },
  { _id: false }
);

const InstallmentPlanSchema = new Schema<IInstallmentPlan>(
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
    planNumber: { type: String, required: true, trim: true },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
      index: true,
    },
    customerName: { type: String, required: true, trim: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
    orderNumber: { type: String, default: null, trim: true },
    productSummary: { type: String, required: true, trim: true },
    totalSaleMinor: { type: Number, required: true, min: 0 },
    downPaymentMinor: { type: Number, default: 0, min: 0 },
    remainingMinor: { type: Number, required: true, min: 0 },
    numberOfInstallments: { type: Number, required: true, min: 1, max: 120 },
    frequency: {
      type: String,
      enum: ["MONTHLY", "WEEKLY", "BIWEEKLY"],
      default: "MONTHLY",
    },
    firstDueDate: { type: Date, required: true },
    schedule: { type: [ScheduledInstallmentSchema], required: true },
    amountPaidMinor: { type: Number, default: 0, min: 0 },
    outstandingMinor: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["ACTIVE", "COMPLETED", "OVERDUE", "CANCELLED"],
      default: "ACTIVE",
      index: true,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    createdByName: { type: String, required: true, trim: true },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

InstallmentPlanSchema.index({ organizationId: 1, planNumber: 1 }, { unique: true });

export const InstallmentPlan: Model<IInstallmentPlan> =
  mongoose.models.InstallmentPlan ||
  mongoose.model<IInstallmentPlan>("InstallmentPlan", InstallmentPlanSchema);
