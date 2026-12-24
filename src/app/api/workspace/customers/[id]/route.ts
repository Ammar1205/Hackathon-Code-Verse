import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireModuleAccess,
} from "@/lib/tenant";
import { customerInputSchema } from "@/lib/validators-stage3";
import { toMinor } from "@/lib/money";
import {
  Customer,
  CustomerCreditEntry,
  InstallmentPayment,
  InstallmentPlan,
  Order,
} from "@/models";
import { computeEffectivePlanStatus } from "@/services/customer.service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["customers", "customer_credit", "installments"],
      "canView"
    );
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid customer ID.", "INVALID_ID");
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const custObjId = new Types.ObjectId(id);

    const [customer, orders, creditEntries, installmentPlans, installmentPayments] =
      await Promise.all([
        Customer.findOne({ _id: custObjId, organizationId: orgObjId }).lean(),
        Order.find({ organizationId: orgObjId, customerId: custObjId })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean(),
        CustomerCreditEntry.find({
          organizationId: orgObjId,
          customerId: custObjId,
        })
          .sort({ createdAt: -1 })
          .limit(100)
          .lean(),
        InstallmentPlan.find({
          organizationId: orgObjId,
          customerId: custObjId,
        })
          .sort({ createdAt: -1 })
          .lean(),
        InstallmentPayment.find({
          organizationId: orgObjId,
          customerId: custObjId,
        })
          .sort({ paidAt: -1 })
          .limit(50)
          .lean(),
      ]);

    if (!customer) {
      throw new HttpError(404, "Customer not found.", "NOT_FOUND");
    }

    const outstandingInstallmentsMinor = installmentPlans.reduce(
      (sum, p) => sum + (p.outstandingMinor || 0),
      0
    );
    const totalOrdersSumMinor = orders.reduce(
      (sum, o) => sum + (o.totalMinor || 0),
      0
    );

    return NextResponse.json({
      customer: {
        id: customer._id.toString(),
        customerCode: customer.customerCode,
        fullName: customer.fullName,
        phone: customer.phone,
        email: customer.email,
        address: customer.address,
        identificationNumber: customer.identificationNumber,
        customerType: customer.customerType,
        creditLimitMinor: customer.creditLimitMinor,
        openingBalanceMinor: customer.openingBalanceMinor,
        outstandingBalanceMinor: customer.outstandingBalanceMinor,
        outstandingCreditMinor: customer.outstandingBalanceMinor,
        totalPurchasesMinor: Math.max(
          customer.totalPurchasesMinor,
          totalOrdersSumMinor
        ),
        totalPaidMinor: customer.totalPaidMinor,
        notes: customer.notes,
        status: customer.status,
        createdAt: customer.createdAt.toISOString(),
      },
      metrics: {
        totalPurchasesMinor: Math.max(
          customer.totalPurchasesMinor,
          totalOrdersSumMinor
        ),
        totalOrdersCount: orders.length,
        totalAmountPaidMinor: customer.totalPaidMinor,
        outstandingCreditMinor: customer.outstandingBalanceMinor,
        outstandingInstallmentsMinor,
      },
      orders: orders.map((o) => ({
        id: o._id.toString(),
        orderNumber: o.orderNumber,
        orderType: o.orderType,
        paymentMethod: o.paymentMethod,
        itemCount: o.itemCount,
        totalMinor: o.totalMinor,
        cashierName: o.cashierName,
        createdAt: o.createdAt.toISOString(),
      })),
      creditEntries: creditEntries.map((e) => ({
        id: e._id.toString(),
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
      installmentPlans: installmentPlans.map((p) => ({
        id: p._id.toString(),
        planNumber: p.planNumber,
        orderNumber: p.orderNumber,
        productSummary: p.productSummary,
        totalSaleMinor: p.totalSaleMinor,
        downPaymentMinor: p.downPaymentMinor,
        remainingMinor: p.remainingMinor,
        amountPaidMinor: p.amountPaidMinor,
        outstandingMinor: p.outstandingMinor,
        numberOfInstallments: p.numberOfInstallments,
        frequency: p.frequency,
        status: computeEffectivePlanStatus(p),
        schedule: p.schedule.map((s) => ({
          installmentNumber: s.installmentNumber,
          dueDate: s.dueDate.toISOString(),
          amountDueMinor: s.amountDueMinor,
          amountPaidMinor: s.amountPaidMinor,
          remainingMinor: s.remainingMinor,
          status:
            s.remainingMinor > 0 && new Date(s.dueDate) < new Date()
              ? "OVERDUE"
              : s.status,
          paymentDate: s.paymentDate ? s.paymentDate.toISOString() : null,
        })),
        createdAt: p.createdAt.toISOString(),
      })),
      installmentPayments: installmentPayments.map((ip) => ({
        id: ip._id.toString(),
        receiptNumber: ip.receiptNumber,
        planNumber: ip.planNumber,
        amountMinor: ip.amountMinor,
        paymentMethod: ip.paymentMethod,
        recordedByName: ip.recordedByName,
        notes: ip.notes,
        paidAt: ip.paidAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("customers", "canEdit");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid customer ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = customerInputSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid customer update.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const isAdmin = ctx.user.role === "ADMIN" || ctx.user.role === "SUPER_ADMIN";
    const updateSet: Record<string, unknown> = {};
    if (parsed.data.fullName !== undefined) updateSet.fullName = parsed.data.fullName;
    if (parsed.data.phone !== undefined) updateSet.phone = parsed.data.phone;
    if (parsed.data.email !== undefined) updateSet.email = parsed.data.email;
    if (parsed.data.address !== undefined) updateSet.address = parsed.data.address;
    if (parsed.data.identificationNumber !== undefined) {
      updateSet.identificationNumber = parsed.data.identificationNumber;
    }
    if (parsed.data.customerType !== undefined) {
      updateSet.customerType = parsed.data.customerType;
    }
    if (parsed.data.notes !== undefined) updateSet.notes = parsed.data.notes;
    if (parsed.data.status !== undefined) updateSet.status = parsed.data.status;
    // Credit limit edits restricted to authorized admins only
    if (parsed.data.creditLimit !== undefined) {
      if (!isAdmin) {
        throw new HttpError(
          403,
          "Only organization administrators can modify customer credit limits.",
          "CREDIT_LIMIT_ADMIN_ONLY"
        );
      }
      updateSet.creditLimitMinor = toMinor(parsed.data.creditLimit);
    }

    const updated = await Customer.findOneAndUpdate(
      {
        _id: new Types.ObjectId(id),
        organizationId: new Types.ObjectId(ctx.organizationId),
      },
      { $set: updateSet },
      { new: true }
    ).lean();
    if (!updated) throw new HttpError(404, "Customer not found.", "NOT_FOUND");

    return NextResponse.json({ id: updated._id.toString(), success: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("customers", "canDelete");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid customer ID.", "INVALID_ID");
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const custObjId = new Types.ObjectId(id);

    const [ordersCount, creditCount, plansCount] = await Promise.all([
      Order.countDocuments({ organizationId: orgObjId, customerId: custObjId }),
      CustomerCreditEntry.countDocuments({
        organizationId: orgObjId,
        customerId: custObjId,
      }),
      InstallmentPlan.countDocuments({
        organizationId: orgObjId,
        customerId: custObjId,
      }),
    ]);

    if (ordersCount + creditCount + plansCount > 0) {
      throw new HttpError(
        409,
        "Customers with orders, credit ledger entries, or installment plans cannot be permanently deleted. Deactivate them instead.",
        "CUSTOMER_HAS_FINANCIAL_HISTORY"
      );
    }

    const deleted = await Customer.findOneAndDelete({
      _id: custObjId,
      organizationId: orgObjId,
    }).lean();
    if (!deleted) throw new HttpError(404, "Customer not found.", "NOT_FOUND");

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
