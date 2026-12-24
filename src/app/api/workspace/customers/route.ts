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
  InstallmentPlan,
} from "@/models";
import { generateNextSequenceCode } from "@/services/inventory.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["customers", "customer_credit", "installments", "pos_terminal"],
      "canView"
    );
    const orgHasCustomerFeature =
      ctx.orgEnabledModules.includes("customers") ||
      ctx.orgEnabledModules.includes("customer_credit") ||
      ctx.orgEnabledModules.includes("installments");
    if (!orgHasCustomerFeature) {
      throw new HttpError(
        403,
        "Customer management modules are not enabled for this organization.",
        "MODULE_FORBIDDEN"
      );
    }
    await connectDB();

    const { searchParams } = new URL(request.url);
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const search = searchParams.get("search")?.trim();
    const customerType =
      searchParams.get("customerType") || searchParams.get("type");
    const status = searchParams.get("status");
    const creditOnly = searchParams.get("creditOnly") === "true";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 25)));

    const filter: Record<string, unknown> = { organizationId: orgObjId };
    if (customerType && customerType !== "ALL") filter.customerType = customerType;
    if (status && status !== "ALL") filter.status = status;
    if (creditOnly) filter.outstandingBalanceMinor = { $gt: 0 };
    if (search) {
      filter.$or = [
        { fullName: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { customerCode: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ];
    }

    const next30Days = new Date(Date.now() + 30 * 86400000);
    const [
      total,
      customers,
      metricsAgg,
      activePlansCount,
      upcomingAgg,
    ] = await Promise.all([
      Customer.countDocuments(filter),
      Customer.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Customer.aggregate([
        { $match: { organizationId: orgObjId } },
        {
          $group: {
            _id: null,
            totalCustomers: { $sum: 1 },
            activeCustomers: {
              $sum: { $cond: [{ $eq: ["$status", "ACTIVE"] }, 1, 0] },
            },
            creditCustomers: {
              $sum: {
                $cond: [{ $gt: ["$outstandingBalanceMinor", 0] }, 1, 0],
              },
            },
            totalOutstandingCreditMinor: { $sum: "$outstandingBalanceMinor" },
          },
        },
      ]),
      InstallmentPlan.countDocuments({
        organizationId: orgObjId,
        status: { $in: ["ACTIVE", "OVERDUE"] },
      }),
      InstallmentPlan.aggregate([
        {
          $match: {
            organizationId: orgObjId,
            status: { $in: ["ACTIVE", "OVERDUE"] },
          },
        },
        { $unwind: "$schedule" },
        {
          $match: {
            "schedule.remainingMinor": { $gt: 0 },
            "schedule.dueDate": { $lte: next30Days },
          },
        },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            amountMinor: { $sum: "$schedule.remainingMinor" },
          },
        },
      ]),
    ]);

    const m = metricsAgg[0] ?? {
      totalCustomers: 0,
      activeCustomers: 0,
      creditCustomers: 0,
      totalOutstandingCreditMinor: 0,
    };

    const summaryPayload = {
      ...m,
      activeInstallmentPlans: activePlansCount,
      upcomingInstallmentCount: upcomingAgg[0]?.count ?? 0,
      upcomingInstallmentMinor: upcomingAgg[0]?.amountMinor ?? 0,
    };

    return NextResponse.json({
      metrics: summaryPayload,
      summary: summaryPayload,
      customers: customers.map((c) => ({
        id: c._id.toString(),
        customerCode: c.customerCode,
        fullName: c.fullName,
        phone: c.phone,
        email: c.email,
        address: c.address,
        identificationNumber: c.identificationNumber,
        customerType: c.customerType,
        creditLimitMinor: c.creditLimitMinor,
        openingBalanceMinor: c.openingBalanceMinor,
        outstandingBalanceMinor: c.outstandingBalanceMinor,
        outstandingCreditMinor: c.outstandingBalanceMinor,
        totalPurchasesMinor: c.totalPurchasesMinor,
        totalPaidMinor: c.totalPaidMinor,
        notes: c.notes,
        status: c.status,
        createdByName: c.createdByName,
        createdAt: c.createdAt.toISOString(),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("customers", "canCreate");
    const body = await request.json();
    const parsed = customerInputSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid customer details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const code = parsed.data.customerCode.toUpperCase();

    const dupCode = await Customer.findOne({
      organizationId: orgObjId,
      customerCode: code,
    }).lean();
    if (dupCode) {
      throw new HttpError(
        409,
        `Customer ID "${code}" already exists in this organization.`,
        "DUPLICATE_CUSTOMER_CODE"
      );
    }

    const dupPhone = await Customer.findOne({
      organizationId: orgObjId,
      phone: parsed.data.phone.trim(),
    })
      .select("fullName customerCode")
      .lean();

    // Only admins can set a non-zero credit limit
    const isAdmin = ctx.user.role === "ADMIN" || ctx.user.role === "SUPER_ADMIN";
    const creditLimitMinor = isAdmin ? toMinor(parsed.data.creditLimit) : 0;
    const openingBalanceMinor = isAdmin
      ? toMinor(parsed.data.openingBalance ?? 0)
      : 0;

    const created = await Customer.create({
      organizationId: orgObjId,
      customerCode: code,
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      email: parsed.data.email,
      address: parsed.data.address,
      identificationNumber: parsed.data.identificationNumber,
      customerType: parsed.data.customerType,
      creditLimitMinor,
      openingBalanceMinor,
      outstandingBalanceMinor: openingBalanceMinor,
      notes: parsed.data.notes,
      status: parsed.data.status,
      createdBy: new Types.ObjectId(ctx.user.id),
      createdByName: ctx.user.name,
    });

    if (openingBalanceMinor > 0) {
      const count = await CustomerCreditEntry.countDocuments({
        organizationId: orgObjId,
      });
      const ref = await generateNextSequenceCode("OPN", count);
      await CustomerCreditEntry.create({
        organizationId: orgObjId,
        customerId: created._id,
        customerName: created.fullName,
        referenceNumber: ref,
        transactionType: "OPENING_BALANCE",
        debitMinor: openingBalanceMinor,
        creditMinor: 0,
        previousBalanceMinor: 0,
        newBalanceMinor: openingBalanceMinor,
        recordedBy: new Types.ObjectId(ctx.user.id),
        recordedByName: ctx.user.name,
        notes: "Initial opening receivable balance",
      });
    }

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "CUSTOMER_CREATED",
      entityType: "Customer",
      entityId: created._id.toString(),
      summary: `${ctx.user.name} created customer "${created.fullName}" (${created.customerCode}).`,
    });

    const warnMsg = dupPhone
      ? `Note: Another customer (${dupPhone.fullName}, ${dupPhone.customerCode}) shares this phone number.`
      : null;

    return NextResponse.json(
      {
        id: created._id.toString(),
        customerCode: created.customerCode,
        phoneWarning: warnMsg,
        warning: warnMsg,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
