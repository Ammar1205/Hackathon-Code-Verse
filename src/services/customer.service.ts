import { Types, type ClientSession } from "mongoose";
import {
  Customer,
  CustomerCreditEntry,
  InstallmentPayment,
  InstallmentPlan,
  type IScheduledInstallment,
} from "@/models";
import { HttpError, type TenantContext } from "@/lib/tenant";
import { toMinor } from "@/lib/money";
import { runWithOptionalTransaction, sessionOpts } from "@/lib/transactions";
import { generateNextSequenceCode } from "@/services/inventory.service";
import { emitFinancialEvent } from "@/services/financial-event.service";
import { writeAuditLog } from "@/services/audit.service";
import type { CreditRepaymentMethod, InstallmentFrequency } from "@/types";

/**
 * Deterministic backend schedule generator using integer minor units.
 * Distributes any rounding remainder onto the final installment so the
 * sum of all scheduled amounts ALWAYS equals remainingMinor exactly.
 */
export function buildInstallmentSchedule(params: {
  remainingMinor: number;
  numberOfInstallments: number;
  frequency: InstallmentFrequency;
  firstDueDate: Date;
}): IScheduledInstallment[] {
  const count = Math.max(1, Math.floor(params.numberOfInstallments));
  const total = Math.max(0, Math.round(params.remainingMinor));
  const baseMinor = Math.floor(total / count);
  const remainderMinor = total - baseMinor * count;

  const schedule: IScheduledInstallment[] = [];
  for (let i = 0; i < count; i++) {
    const due = new Date(params.firstDueDate);
    if (params.frequency === "MONTHLY") {
      due.setMonth(due.getMonth() + i);
    } else if (params.frequency === "BIWEEKLY") {
      due.setDate(due.getDate() + i * 14);
    } else {
      due.setDate(due.getDate() + i * 7);
    }

    const amountDueMinor = i === count - 1 ? baseMinor + remainderMinor : baseMinor;
    schedule.push({
      installmentNumber: i + 1,
      dueDate: due,
      amountDueMinor,
      amountPaidMinor: 0,
      remainingMinor: amountDueMinor,
      status: "PENDING",
      paymentDate: null,
    });
  }

  return schedule;
}

/**
 * Refreshes OVERDUE status on unpaid scheduled installments past due date.
 */
export function computeEffectivePlanStatus(plan: {
  status: string;
  outstandingMinor: number;
  schedule: IScheduledInstallment[];
}) {
  if (plan.status === "CANCELLED") return "CANCELLED" as const;
  if (plan.outstandingMinor <= 0) return "COMPLETED" as const;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const hasOverdue = plan.schedule.some(
    (s) => s.remainingMinor > 0 && new Date(s.dueDate) < now
  );
  return hasOverdue ? ("OVERDUE" as const) : ("ACTIVE" as const);
}

/**
 * Records a credit sale debit entry against a customer inside an existing transaction.
 * Enforces credit limit strictly on the backend (no unauthorized override).
 */
export async function recordCustomerCreditSale(params: {
  ctx: TenantContext;
  customerId: string;
  branchId: string;
  orderId: Types.ObjectId;
  orderNumber: string;
  amountMinor: number;
  dueDate: Date | null;
  session: ClientSession | null;
}) {
  const orgObjId = new Types.ObjectId(params.ctx.organizationId);
  const opts = sessionOpts(params.session);

  const customer = await Customer.findOne(
    {
      _id: new Types.ObjectId(params.customerId),
      organizationId: orgObjId,
      status: "ACTIVE",
    },
    null,
    opts
  );

  if (!customer) {
    throw new HttpError(404, "Selected customer was not found or is inactive.", "CUSTOMER_NOT_FOUND");
  }

  const nextBalanceMinor = customer.outstandingBalanceMinor + params.amountMinor;
  if (
    customer.creditLimitMinor > 0 &&
    nextBalanceMinor > customer.creditLimitMinor
  ) {
    throw new HttpError(
      409,
      `Credit limit exceeded for ${customer.fullName}. Limit: ${(
        customer.creditLimitMinor / 100
      ).toLocaleString()}, current balance: ${(
        customer.outstandingBalanceMinor / 100
      ).toLocaleString()}, requested: ${(params.amountMinor / 100).toLocaleString()}.`,
      "CREDIT_LIMIT_EXCEEDED"
    );
  }

  const prevBalanceMinor = customer.outstandingBalanceMinor;
  customer.outstandingBalanceMinor = nextBalanceMinor;
  customer.totalPurchasesMinor += params.amountMinor;
  await customer.save(opts);

  const entryCount = await CustomerCreditEntry.countDocuments({
    organizationId: orgObjId,
  });
  const referenceNumber = await generateNextSequenceCode("CRD", entryCount);

  const [entry] = await CustomerCreditEntry.create(
    [
      {
        organizationId: orgObjId,
        branchId: new Types.ObjectId(params.branchId),
        customerId: customer._id,
        customerName: customer.fullName,
        referenceNumber,
        idempotencyKey: `credit-sale-${params.orderId.toString()}`,
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        transactionType: "CREDIT_SALE",
        debitMinor: params.amountMinor,
        creditMinor: 0,
        previousBalanceMinor: prevBalanceMinor,
        newBalanceMinor: nextBalanceMinor,
        dueDate: params.dueDate,
        recordedBy: new Types.ObjectId(params.ctx.user.id),
        recordedByName: params.ctx.user.name,
        notes: `POS credit sale ${params.orderNumber}`,
      },
    ],
    opts
  );

  await emitFinancialEvent({
    organizationId: params.ctx.organizationId,
    branchId: params.branchId,
    eventRef: `CREDIT_SALE:${params.orderId.toString()}`,
    eventType: "CREDIT_SALE",
    sourceModule: "pos_terminal",
    sourceRecordId: params.orderId.toString(),
    sourceReference: params.orderNumber,
    amountMinor: params.amountMinor,
    currency: params.ctx.organization.currency,
    paymentMethod: "CREDIT",
    accountHint: "Accounts Receivable",
    recordedBy: params.ctx.user.id,
    recordedByName: params.ctx.user.name,
    notes: `Credit sale to ${customer.fullName}`,
    session: params.session,
  });

  return { customer, entry };
}

/**
 * Records a partial or full credit repayment (receivables collection — NOT sales revenue).
 * Uses idempotency key and transaction safety to prevent duplicate repayments or negative balance.
 */
export async function recordCustomerCreditRepayment(
  ctx: TenantContext,
  input: {
    customerId: string;
    branchId: string;
    amount: number;
    paymentMethod: CreditRepaymentMethod;
    idempotencyKey: string;
    notes?: string;
  }
) {
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const amountMinor = toMinor(input.amount);
  if (amountMinor <= 0) {
    throw new HttpError(400, "Repayment amount must be positive.", "INVALID_AMOUNT");
  }

  // Deduplicate repeated submits
  const existing = await CustomerCreditEntry.findOne({
    organizationId: orgObjId,
    idempotencyKey: input.idempotencyKey,
  }).lean();
  if (existing) {
    return { entry: existing, deduplicated: true };
  }

  const result = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const customer = await Customer.findOne(
      { _id: new Types.ObjectId(input.customerId), organizationId: orgObjId },
      null,
      opts
    );
    if (!customer) {
      throw new HttpError(404, "Customer not found.", "NOT_FOUND");
    }
    if (customer.outstandingBalanceMinor <= 0) {
      throw new HttpError(
        400,
        `${customer.fullName} has no outstanding credit balance.`,
        "NO_OUTSTANDING_BALANCE"
      );
    }
    if (amountMinor > customer.outstandingBalanceMinor) {
      throw new HttpError(
        400,
        `Repayment exceeds outstanding credit balance of ${(
          customer.outstandingBalanceMinor / 100
        ).toLocaleString()} ${ctx.organization.currency}.`,
        "OVERPAYMENT_BLOCKED"
      );
    }

    const prevBalanceMinor = customer.outstandingBalanceMinor;
    const newBalanceMinor = prevBalanceMinor - amountMinor;
    customer.outstandingBalanceMinor = newBalanceMinor;
    customer.totalPaidMinor += amountMinor;
    await customer.save(opts);

    const count = await CustomerCreditEntry.countDocuments({
      organizationId: orgObjId,
    });
    const referenceNumber = await generateNextSequenceCode("PAY", count);

    const [entry] = await CustomerCreditEntry.create(
      [
        {
          organizationId: orgObjId,
          branchId: new Types.ObjectId(input.branchId),
          customerId: customer._id,
          customerName: customer.fullName,
          referenceNumber,
          idempotencyKey: input.idempotencyKey,
          transactionType: "REPAYMENT",
          debitMinor: 0,
          creditMinor: amountMinor,
          previousBalanceMinor: prevBalanceMinor,
          newBalanceMinor,
          paymentMethod: input.paymentMethod,
          recordedBy: new Types.ObjectId(ctx.user.id),
          recordedByName: ctx.user.name,
          notes: input.notes || "Credit repayment received",
        },
      ],
      opts
    );

    await emitFinancialEvent({
      organizationId: ctx.organizationId,
      branchId: input.branchId,
      eventRef: `CREDIT_REPAYMENT:${entry._id.toString()}`,
      eventType: "CREDIT_REPAYMENT",
      sourceModule: "customer_credit",
      sourceRecordId: entry._id.toString(),
      sourceReference: referenceNumber,
      amountMinor,
      currency: ctx.organization.currency,
      paymentMethod: input.paymentMethod,
      accountHint: "Accounts Receivable Collection",
      recordedBy: ctx.user.id,
      recordedByName: ctx.user.name,
      notes: `Credit repayment from ${customer.fullName}`,
      session,
    });

    return entry.toObject();
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: input.branchId,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "CREDIT_REPAYMENT_RECORDED",
    entityType: "CustomerCreditEntry",
    entityId: result._id.toString(),
    summary: `${ctx.user.name} recorded credit repayment ${result.referenceNumber} (${(
      amountMinor / 100
    ).toLocaleString()} ${ctx.organization.currency}).`,
  });

  return { entry: result, deduplicated: false };
}

/**
 * Creates an immutable reversal transaction for a prior credit ledger entry.
 */
export async function reverseCustomerCreditEntry(
  ctx: TenantContext,
  entryId: string,
  reason: string
) {
  if (!Types.ObjectId.isValid(entryId)) {
    throw new HttpError(400, "Invalid ledger entry ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);

  const reversed = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const original = await CustomerCreditEntry.findOne(
      { _id: new Types.ObjectId(entryId), organizationId: orgObjId },
      null,
      opts
    ).lean();
    if (!original) {
      throw new HttpError(404, "Ledger entry not found.", "NOT_FOUND");
    }
    if (original.transactionType === "REVERSAL") {
      throw new HttpError(400, "A reversal entry cannot be reversed again.", "ALREADY_REVERSAL");
    }
    const alreadyReversed = await CustomerCreditEntry.findOne(
      { organizationId: orgObjId, reversedEntryId: original._id },
      null,
      opts
    ).lean();
    if (alreadyReversed) {
      throw new HttpError(409, "This ledger entry has already been reversed.", "ALREADY_REVERSED");
    }

    const customer = await Customer.findOne(
      { _id: original.customerId, organizationId: orgObjId },
      null,
      opts
    );
    if (!customer) throw new HttpError(404, "Customer not found.", "NOT_FOUND");

    const prevBalanceMinor = customer.outstandingBalanceMinor;
    // Flip debit/credit
    const reversalDebitMinor = original.creditMinor;
    const reversalCreditMinor = original.debitMinor;
    const newBalanceMinor = Math.max(
      0,
      prevBalanceMinor + reversalDebitMinor - reversalCreditMinor
    );

    customer.outstandingBalanceMinor = newBalanceMinor;
    await customer.save(opts);

    const count = await CustomerCreditEntry.countDocuments({
      organizationId: orgObjId,
    });
    const referenceNumber = await generateNextSequenceCode("REV", count);

    const [rev] = await CustomerCreditEntry.create(
      [
        {
          organizationId: orgObjId,
          branchId: original.branchId,
          customerId: customer._id,
          customerName: customer.fullName,
          referenceNumber,
          transactionType: "REVERSAL",
          debitMinor: reversalDebitMinor,
          creditMinor: reversalCreditMinor,
          previousBalanceMinor: prevBalanceMinor,
          newBalanceMinor,
          reversedEntryId: original._id,
          recordedBy: new Types.ObjectId(ctx.user.id),
          recordedByName: ctx.user.name,
          notes: `Reversal of ${original.referenceNumber}: ${reason}`,
        },
      ],
      opts
    );
    return rev.toObject();
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "CREDIT_ENTRY_REVERSED",
    entityType: "CustomerCreditEntry",
    entityId: reversed._id.toString(),
    summary: `${ctx.user.name} issued reversal ${reversed.referenceNumber}: ${reason}`,
  });

  return reversed;
}

/**
 * Records a full or partial payment against an InstallmentPlan.
 * Applies payment cleanly in order across pending/overdue installments.
 */
export async function recordInstallmentPayment(
  ctx: TenantContext,
  planId: string,
  input: {
    branchId: string;
    amount: number;
    paymentMethod: CreditRepaymentMethod;
    idempotencyKey: string;
    notes?: string;
  }
) {
  if (!Types.ObjectId.isValid(planId)) {
    throw new HttpError(400, "Invalid installment plan ID.", "INVALID_ID");
  }
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const amountMinor = toMinor(input.amount);
  if (amountMinor <= 0) {
    throw new HttpError(400, "Payment amount must be greater than zero.", "INVALID_AMOUNT");
  }

  const dup = await InstallmentPayment.findOne({
    organizationId: orgObjId,
    idempotencyKey: input.idempotencyKey,
  }).lean();
  if (dup) {
    return { payment: dup, deduplicated: true };
  }

  const payment = await runWithOptionalTransaction(async (session) => {
    const opts = sessionOpts(session);
    const plan = await InstallmentPlan.findOne(
      { _id: new Types.ObjectId(planId), organizationId: orgObjId },
      null,
      opts
    );
    if (!plan) {
      throw new HttpError(404, "Installment plan not found.", "NOT_FOUND");
    }
    if (plan.status === "COMPLETED" || plan.status === "CANCELLED") {
      throw new HttpError(
        400,
        `Cannot record payment on a ${plan.status.toLowerCase()} plan.`,
        "PLAN_NOT_PAYABLE"
      );
    }
    if (amountMinor > plan.outstandingMinor) {
      throw new HttpError(
        400,
        `Payment exceeds remaining installment balance of ${(
          plan.outstandingMinor / 100
        ).toLocaleString()} ${ctx.organization.currency}.`,
        "OVERPAYMENT_BLOCKED"
      );
    }

    let remainingToApply = amountMinor;
    const allocations: Array<{ installmentNumber: number; appliedMinor: number }> = [];
    const now = new Date();

    for (const inst of plan.schedule) {
      if (remainingToApply <= 0) break;
      if (inst.remainingMinor <= 0) continue;

      const applyMinor = Math.min(remainingToApply, inst.remainingMinor);
      inst.amountPaidMinor += applyMinor;
      inst.remainingMinor -= applyMinor;
      inst.paymentDate = now;
      inst.status = inst.remainingMinor === 0 ? "PAID" : "PARTIALLY_PAID";

      allocations.push({
        installmentNumber: inst.installmentNumber,
        appliedMinor: applyMinor,
      });
      remainingToApply -= applyMinor;
    }

    plan.amountPaidMinor += amountMinor;
    plan.outstandingMinor = Math.max(0, plan.outstandingMinor - amountMinor);
    plan.status = computeEffectivePlanStatus(plan);
    await plan.save(opts);

    await Customer.findByIdAndUpdate(
      plan.customerId,
      { $inc: { totalPaidMinor: amountMinor } },
      opts
    );

    const payCount = await InstallmentPayment.countDocuments({
      organizationId: orgObjId,
    });
    const receiptNumber = await generateNextSequenceCode("EMI-PAY", payCount);

    const [createdPayment] = await InstallmentPayment.create(
      [
        {
          organizationId: orgObjId,
          branchId: new Types.ObjectId(input.branchId),
          planId: plan._id,
          planNumber: plan.planNumber,
          customerId: plan.customerId,
          customerName: plan.customerName,
          receiptNumber,
          idempotencyKey: input.idempotencyKey,
          amountMinor,
          paymentMethod: input.paymentMethod,
          allocations,
          recordedBy: new Types.ObjectId(ctx.user.id),
          recordedByName: ctx.user.name,
          notes: input.notes || "",
          paidAt: now,
        },
      ],
      opts
    );

    await emitFinancialEvent({
      organizationId: ctx.organizationId,
      branchId: input.branchId,
      eventRef: `INSTALLMENT_REPAYMENT:${createdPayment._id.toString()}`,
      eventType: "INSTALLMENT_REPAYMENT",
      sourceModule: "installments",
      sourceRecordId: createdPayment._id.toString(),
      sourceReference: receiptNumber,
      amountMinor,
      currency: ctx.organization.currency,
      paymentMethod: input.paymentMethod,
      accountHint: "Installment Receivables Collection",
      recordedBy: ctx.user.id,
      recordedByName: ctx.user.name,
      notes: `Installment payment for ${plan.planNumber} (${plan.customerName})`,
      session,
    });

    return createdPayment.toObject();
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: input.branchId,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "INSTALLMENT_PAYMENT_RECORDED",
    entityType: "InstallmentPayment",
    entityId: payment._id.toString(),
    summary: `${ctx.user.name} collected ${(amountMinor / 100).toLocaleString()} ${ctx.organization.currency} on plan ${payment.planNumber} (${payment.receiptNumber}).`,
  });

  return { payment, deduplicated: false };
}
