import { z } from "zod";

export const accountInputSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Account code is required")
    .max(20)
    .regex(/^[A-Za-z0-9-]+$/, "Use letters, numbers, or hyphens"),
  name: z.string().trim().min(2, "Account name is required").max(120),
  category: z.enum(["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"]),
  subType: z.string().trim().min(2).max(50).optional().default("CUSTOM"),
  parentAccountId: z.string().nullable().optional().default(null),
  description: z.string().trim().max(300).optional().default(""),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export const manualJournalSchema = z.object({
  branchId: z.string().nullable().optional(),
  transactionDate: z.string().optional(),
  description: z.string().trim().min(3, "Description is required").max(300),
  idempotencyKey: z.string().trim().min(8).max(120),
  lines: z
    .array(
      z.object({
        accountId: z.string().min(1, "Account is required"),
        debit: z.coerce.number().min(0).default(0),
        credit: z.coerce.number().min(0).default(0),
        memo: z.string().trim().max(200).optional().default(""),
      })
    )
    .min(2, "Journal entry requires at least two balanced lines"),
});

export const openingBalanceSchema = z.object({
  branchId: z.string().nullable().optional(),
  asOfDate: z.string().optional(),
  notes: z.string().trim().max(300).optional().default("Opening balance entry"),
  idempotencyKey: z.string().trim().min(8).max(120),
  balances: z
    .array(
      z.object({
        accountId: z.string().min(1),
        amount: z.coerce.number().positive("Amount must be positive"),
        side: z.enum(["DEBIT", "CREDIT"]),
      })
    )
    .min(1, "Add at least one account opening balance"),
});

export const journalReversalSchema = z.object({
  reason: z.string().trim().min(3, "Reversal reason is required").max(300),
});

export const orderRefundSchema = z.object({
  reason: z.string().trim().min(3, "Refund reason is required").max(300),
  refundMethod: z.enum(["CASH", "CARD", "CREDIT_REVERSAL"]).default("CASH"),
  restockItems: z.boolean().default(true),
  idempotencyKey: z.string().trim().min(8).max(120),
});

export const vendorPaymentSchema = z.object({
  branchId: z.string().optional(),
  amount: z.coerce.number().positive("Payment amount must be positive"),
  paymentMethod: z
    .enum(["CASH", "CARD", "BANK_TRANSFER", "OTHER"])
    .default("CASH"),
  paymentReference: z.string().trim().max(80).optional().default(""),
  idempotencyKey: z.string().trim().min(8).max(120),
  notes: z.string().trim().max(300).optional().default(""),
});
