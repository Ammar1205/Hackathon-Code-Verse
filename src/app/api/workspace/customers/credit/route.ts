import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireModuleAccess,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import {
  creditRepaymentSchema,
  creditReversalSchema,
} from "@/lib/validators-stage3";
import { Customer, CustomerCreditEntry } from "@/models";
import {
  recordCustomerCreditRepayment,
  reverseCustomerCreditEntry,
} from "@/services/customer.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireModuleAccess("customer_credit", "canView");
    await connectDB();

    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get("customerId");
    const orgObjId = new Types.ObjectId(ctx.organizationId);

    const entryFilter: Record<string, unknown> = { organizationId: orgObjId };
    if (customerId && Types.ObjectId.isValid(customerId)) {
      entryFilter.customerId = new Types.ObjectId(customerId);
    }

    const now = new Date();
    const [customers, entries, totalsAgg, overdueAgg] = await Promise.all([
      Customer.find({
        organizationId: orgObjId,
        $or: [
          { outstandingBalanceMinor: { $gt: 0 } },
          { creditLimitMinor: { $gt: 0 } },
        ],
      })
        .sort({ outstandingBalanceMinor: -1 })
        .lean(),
      CustomerCreditEntry.find(entryFilter)
        .sort({ createdAt: -1 })
        .limit(120)
        .lean(),
      CustomerCreditEntry.aggregate([
        { $match: { organizationId: orgObjId } },
        {
          $group: {
            _id: null,
            totalIssuedMinor: {
              $sum: {
                $cond: [
                  { $in: ["$transactionType", ["CREDIT_SALE", "OPENING_BALANCE"]] },
                  "$debitMinor",
                  0,
                ],
              },
            },
            totalRecoveredMinor: {
              $sum: {
                $cond: [
                  { $eq: ["$transactionType", "REPAYMENT"] },
                  "$creditMinor",
                  0,
                ],
              },
            },
          },
        },
      ]),
      CustomerCreditEntry.aggregate([
        {
          $match: {
            organizationId: orgObjId,
            transactionType: "CREDIT_SALE",
            dueDate: { $lt: now },
          },
        },
        {
          $group: {
            _id: "$customerId",
            dueDebitMinor: { $sum: "$debitMinor" },
          },
        },
      ]),
    ]);

    const overdueSet = new Set(overdueAgg.map((r) => r._id.toString()));
    let totalOutstandingMinor = 0;
    let overdueCreditMinor = 0;

    const customerBalances = customers.map((c) => {
      totalOutstandingMinor += c.outstandingBalanceMinor;
      const isOverdue =
        c.outstandingBalanceMinor > 0 && overdueSet.has(c._id.toString());
      if (isOverdue) overdueCreditMinor += c.outstandingBalanceMinor;
      return {
        id: c._id.toString(),
        customerCode: c.customerCode,
        fullName: c.fullName,
        phone: c.phone,
        creditLimitMinor: c.creditLimitMinor,
        outstandingBalanceMinor: c.outstandingBalanceMinor,
        outstandingCreditMinor: c.outstandingBalanceMinor,
        overdueAmountMinor: isOverdue ? c.outstandingBalanceMinor : 0,
        isOverdue,
      };
    });

    const summaryPayload = {
      totalCreditIssuedMinor: totalsAgg[0]?.totalIssuedMinor ?? 0,
      totalCreditRecoveredMinor: totalsAgg[0]?.totalRecoveredMinor ?? 0,
      totalOutstandingMinor,
      overdueCreditMinor,
    };

    return NextResponse.json({
      metrics: summaryPayload,
      summary: summaryPayload,
      customerBalances,
      customers: customerBalances,
      entries: entries.map((e) => ({
        id: e._id.toString(),
        customerId: e.customerId.toString(),
        customerName: e.customerName,
        referenceNumber: e.referenceNumber,
        orderNumber: e.orderNumber,
        transactionType: e.transactionType,
        debitMinor: e.debitMinor,
        creditMinor: e.creditMinor,
        previousBalanceMinor: e.previousBalanceMinor,
        newBalanceMinor: e.newBalanceMinor,
        paymentMethod: e.paymentMethod,
        dueDate: e.dueDate ? e.dueDate.toISOString() : null,
        recordedByName: e.recordedByName,
        notes: e.notes,
        createdAt: e.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    await connectDB();

    if (body.action === "REVERSE" || body.action === "REVERSAL") {
      const ctx = await requireModuleAccess("customer_credit", "canApprove");
      const parsed = creditReversalSchema.safeParse(body);
      if (!parsed.success) {
        throw new HttpError(
          400,
          parsed.error.issues[0]?.message || "Invalid reversal payload.",
          "VALIDATION_ERROR"
        );
      }
      const rev = await reverseCustomerCreditEntry(
        ctx,
        parsed.data.entryId,
        parsed.data.reason
      );
      return NextResponse.json(
        {
          id: rev._id.toString(),
          referenceNumber: rev.referenceNumber,
          entry: {
            id: rev._id.toString(),
            referenceNumber: rev.referenceNumber,
          },
        },
        { status: 201 }
      );
    }

    const ctx = await requireModuleAccess("customer_credit", "canCreate");
    const parsed = creditRepaymentSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid repayment details.",
        "VALIDATION_ERROR"
      );
    }

    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);
    const { entry, deduplicated } = await recordCustomerCreditRepayment(ctx, {
      ...parsed.data,
      branchId,
    });

    return NextResponse.json(
      {
        deduplicated,
        entry: {
          id: entry._id.toString(),
          referenceNumber: entry.referenceNumber,
          customerName: entry.customerName,
          creditMinor: entry.creditMinor,
          previousBalanceMinor: entry.previousBalanceMinor,
          newBalanceMinor: entry.newBalanceMinor,
          paymentMethod: entry.paymentMethod,
          recordedByName: entry.recordedByName,
          createdAt: new Date(entry.createdAt).toISOString(),
        },
      },
      { status: deduplicated ? 200 : 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
