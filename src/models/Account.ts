import mongoose, { Schema, type Document, type Model, type Types } from "mongoose";
import type { AccountCategory, NormalBalance, RecordStatus } from "@/types";

export interface IAccount extends Document {
  organizationId: Types.ObjectId;
  code: string;
  name: string;
  category: AccountCategory;
  subType: string;
  normalBalance: NormalBalance;
  parentAccountId: Types.ObjectId | null;
  isSystem: boolean;
  status: RecordStatus;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

const AccountSchema = new Schema<IAccount>(
  {
    organizationId: {
      type: Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    code: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"],
      required: true,
      index: true,
    },
    subType: { type: String, required: true, trim: true, uppercase: true },
    normalBalance: {
      type: String,
      enum: ["DEBIT", "CREDIT"],
      required: true,
    },
    parentAccountId: {
      type: Schema.Types.ObjectId,
      ref: "Account",
      default: null,
    },
    isSystem: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      index: true,
    },
    description: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

AccountSchema.index({ organizationId: 1, code: 1 }, { unique: true });
AccountSchema.index({ organizationId: 1, category: 1, code: 1 });

export const Account: Model<IAccount> =
  mongoose.models.Account || mongoose.model<IAccount>("Account", AccountSchema);
