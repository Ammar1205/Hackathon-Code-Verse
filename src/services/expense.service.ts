import { Types } from "mongoose";
import { Expense, ExpenseCategory, ExpensePayment } from "@/models";
import { HttpError, type TenantContext } from "@/lib/tenant";
import { toMinor } from "@/lib/money";
import { runWithOptionalTransaction, sessionOpts } from "@/lib/transactions";
import { generateNextSequenceCode } from "@/services/inventory.service";
import { emitFinancialEvent } from "@/services/financial-event.service";
import { writeAuditLog } from "@/services/audit.service";
import type { ExpensePaymentMethod } from "@/types";

const DEFAULT_EXPENSE_CATEGORIES = [
  { name: "Rent", description: "Branch and facility lease payments" },
  { name: "Utilities", description: "Electricity, water, gas, and internet bills" },
  { name: "Transportation", description: "Deliveries, fuel, and logistics" },
  { name: "Maintenance", description: "Equipment repairs and premises upkeep" },
  { name: "Marketing", description: "Promotions, print flyers, and digital ads" },
  { name: "Office Supplies", description: "Stationery, packaging, and consumables" },
  { name: "Miscellaneous", description: "Other approved operational expenses" },
];

export async function ensureDefaultExpenseCategories(organizationId: string) {
  const orgObjId = new Types.ObjectId(organizationId);
  const existingCount = await ExpenseCategory.countDocuments({
    organizationId: orgObjId,
  });
  if (existingCount > 0) return;

  await ExpenseCategory.bulkWrite(
    DEFAULT_EXPENSE_CATEGORIES.map((c) => ({
      updateOne: {
        filter: { organizationId: orgObjId, name: c.name },
        update: {
          $setOnInsert: {
            organizationId: orgObjId,
            name: c.name,
            description: c.description,
            isSystem: true,
            status: "ACTIVE",
          },
        },
        upsert: true,
      },
    }))
  );
}

export async function reviewExpenseRequest(
  ctx: TenantContext,
  expenseId: string,
  action: "APPROVE" | "REJECT",
  approvalRemarks = ""
) {
  if (!Types.ObjectId.isValid(expenseId)) {
    throw new HttpError(400, "Invalid expense ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const expense = await Expense.findOne({
    _id: new Types.ObjectId(expenseId),
    organizationId: orgObjId,
    approvalStatus: "PENDING",
  });

  if (!expense) {
    throw new HttpError(404, "Pending expense not found.", "NOT_FOUND");
  }

  // Prevent unauthorized self-approval
  if (
    expense.submittedBy.toString() === ctx.user.id &&
    ctx.user.role === "TEAM_MEMBER"
  ) {
    throw new HttpError(
      403,
      "You cannot approve your own expense claim.",
      "SELF_APPROVAL_FORBIDDEN"
    );
  }

  if (action === "REJECT" && !approvalRemarks.trim()) {
    throw new HttpError(
      400,
      "Provide remarks explaining why this expense is rejected.",
      "REASON_REQUIRED"
    );
  }

  expense.approvalStatus = action === "APPROVE" ? "APPROVED" : "REJECTED";
  expense.approvedBy = new Types.ObjectId(ctx.user.id);
  expense.approvedByName = ctx.user.name;
  expense.approvedAt = new Date();
  expense.approvalRemarks = approvalRemarks.trim();
  // Note: Approval NEVER marks paymentStatus as PAID!
  await expense.save();

  if (action === "APPROVE") {
    await emitFinancialEvent({
      organizationId: ctx.organizationId,
      branchId: expense.branchId.toString(),
      eventRef: `EXPENSE_APPROVAL:${expense._id.toString()}`,
      eventType: "EXPENSE_APPROVAL",
      sourceModule: "expense_approvals",
      sourceRecordId: expense._id.toString(),
      sourceReference: expense.expenseNumber,
      amountMinor: expense.amountMinor,
      currency: ctx.organization.currency,
      accountHint: expense.categoryName,
      recordedBy: ctx.user.id,
      recordedByName: ctx.user.name,
      notes: `Approved expense: ${expense.title} (Non-cash accrual)`,
    });
  }

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: expense.branchId.toString(),
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: action === "APPROVE" ? "EXPENSE_APPROVED" : "EXPENSE_REJECTED",
    entityType: "Expense",
    entityId: expense._id.toString(),
    summary: `${ctx.user.name} ${action.toLowerCase()}d expense ${expense.expenseNumber} (${expense.title}).`,
  });

  return expense;
}

export async function recordExpensePayment(
  ctx: TenantContext,
  expenseId: string,
  input: {
    amount: number;
    paymentMethod: ExpensePaymentMethod;
    paymentAccount?: string;
    paymentReference?: string;
    paidAt?: string;
    idempotencyKey: string;
    notes?: string;
  }
) {
  if (!Types.ObjectId.isValid(expenseId)) {
    throw new HttpError(400, "Invalid expense ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const amountMinor = toMinor(input.amount);
  if (amountMinor <= 0) {
    throw new HttpError(400, "Payment amount must be positive.", "INVALID_AMOUNT");
  }

  const dup = await ExpensePayment.findOne({
    organizationId: orgObjId,
    idempotencyKey: input.idempotencyKey,
  }).lean();
  if (dup) return { payment: dup, deduplicated: true };

  const payment = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const expense = await Expense.findOne(
      { _id: new Types.ObjectId(expenseId), organizationId: orgObjId },
      null,
      opts
    );
    if (!expense) {
      throw new HttpError(404, "Expense not found.", "NOT_FOUND");
    }
    if (expense.approvalStatus !== "APPROVED") {
      throw new HttpError(
        400,
        "Only approved expenses can be paid.",
        "EXPENSE_NOT_APPROVED"
      );
    }
    if (expense.paymentStatus === "PAID" || expense.remainingAmountMinor <= 0) {
      throw new HttpError(409, "This expense is already fully paid.", "ALREADY_PAID");
    }
    if (amountMinor > expense.remainingAmountMinor) {
      throw new HttpError(
        400,
        `Payment exceeds remaining approved amount of ${(
          expense.remainingAmountMinor / 100
        ).toLocaleString()} ${ctx.organization.currency}.`,
        "OVERPAYMENT_BLOCKED"
      );
    }

    expense.paidAmountMinor += amountMinor;
    expense.remainingAmountMinor -= amountMinor;
    expense.paymentStatus =
      expense.remainingAmountMinor === 0 ? "PAID" : "PARTIALLY_PAID";
    await expense.save(opts);

    const count = await ExpensePayment.countDocuments({
      organizationId: orgObjId,
    });
    const receiptNumber = await generateNextSequenceCode("EXPP", count);

    const [created] = await ExpensePayment.create(
      [
        {
          organizationId: orgObjId,
          branchId: expense.branchId,
          expenseId: expense._id,
          expenseNumber: expense.expenseNumber,
          expenseTitle: expense.title,
          receiptNumber,
          idempotencyKey: input.idempotencyKey,
          amountMinor,
          paymentMethod: input.paymentMethod,
          paymentAccount: input.paymentAccount || "Petty Cash",
          paymentReference: input.paymentReference || "",
          paidAt: input.paidAt ? new Date(input.paidAt) : new Date(),
          recordedBy: new Types.ObjectId(ctx.user.id),
          recordedByName: ctx.user.name,
          notes: input.notes || "",
        },
      ],
      opts
    );

    await emitFinancialEvent({
      organizationId: ctx.organizationId,
      branchId: expense.branchId.toString(),
      eventRef: `EXPENSE_PAYMENT:${created._id.toString()}`,
      eventType: "EXPENSE_PAYMENT",
      sourceModule: "expense_payments",
      sourceRecordId: created._id.toString(),
      sourceReference: receiptNumber,
      amountMinor,
      currency: ctx.organization.currency,
      paymentMethod: input.paymentMethod,
      accountHint: input.paymentAccount || expense.categoryName,
      recordedBy: ctx.user.id,
      recordedByName: ctx.user.name,
      notes: `Paid expense ${expense.expenseNumber}: ${expense.title}`,
      session,
    });

    return created.toObject();
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: payment.branchId.toString(),
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "EXPENSE_PAYMENT_RECORDED",
    entityType: "ExpensePayment",
    entityId: payment._id.toString(),
    summary: `${ctx.user.name} paid ${(amountMinor / 100).toLocaleString()} ${ctx.organization.currency} for ${payment.expenseNumber} (${payment.receiptNumber}).`,
  });

  return { payment, deduplicated: false };
}
