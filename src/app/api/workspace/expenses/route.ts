import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  resolveAuthorizedBranchFilter,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { expenseCreateSchema } from "@/lib/validators-stage3";
import { toMinor } from "@/lib/money";
import { Branch, Expense, ExpenseCategory, ExpensePayment } from "@/models";
import { ensureDefaultExpenseCategories } from "@/services/expense.service";
import { generateNextSequenceCode } from "@/services/inventory.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["my_expenses", "expense_approvals", "expense_payments"],
      "canView"
    );
    await connectDB();
    await ensureDefaultExpenseCategories(ctx.organizationId);

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const { searchParams } = new URL(request.url);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );
    const scope = searchParams.get("scope") || "ALL"; // MINE | APPROVALS | PAYMENTS | ALL
    const search = searchParams.get("search")?.trim();
    const categoryId = searchParams.get("categoryId");
    const approvalStatus = searchParams.get("approvalStatus");
    const paymentStatus = searchParams.get("paymentStatus");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || 25)));

    const isAdmin = ctx.user.role === "ADMIN" || ctx.user.role === "SUPER_ADMIN";
    const baseFilter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) baseFilter.branchId = { $in: branchFilter };

    // Non-admins without approval/payment rights only see their own expenses
    const canSeeOrgExpenses =
      isAdmin ||
      Boolean(ctx.modulePermissions.expense_approvals?.canView) ||
      Boolean(ctx.modulePermissions.expense_payments?.canView);

    const filter: Record<string, unknown> = { ...baseFilter };
    if (scope === "MINE" || !canSeeOrgExpenses) {
      filter.submittedBy = new Types.ObjectId(ctx.user.id);
    } else if (scope === "PAYMENTS") {
      filter.approvalStatus = "APPROVED";
    }

    if (categoryId && categoryId !== "ALL" && Types.ObjectId.isValid(categoryId)) {
      filter.categoryId = new Types.ObjectId(categoryId);
    }
    if (approvalStatus && approvalStatus !== "ALL") {
      filter.approvalStatus = approvalStatus;
    }
    if (paymentStatus && paymentStatus !== "ALL") {
      filter.paymentStatus = paymentStatus;
    }
    if (startDate || endDate) {
      const range: Record<string, Date> = {};
      if (startDate) range.$gte = new Date(startDate);
      if (endDate) {
        const d = new Date(endDate);
        d.setHours(23, 59, 59, 999);
        range.$lte = d;
      }
      filter.expenseDate = range;
    }
    if (search) {
      filter.$or = [
        { expenseNumber: { $regex: search, $options: "i" } },
        { title: { $regex: search, $options: "i" } },
        { categoryName: { $regex: search, $options: "i" } },
        { submittedByName: { $regex: search, $options: "i" } },
      ];
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [total, expenses, allForSummary, paymentHistory, categories, branches] =
      await Promise.all([
        Expense.countDocuments(filter),
        Expense.find(filter)
          .sort({ expenseDate: -1, createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        Expense.find(
          scope === "MINE" || !canSeeOrgExpenses
            ? { ...baseFilter, submittedBy: new Types.ObjectId(ctx.user.id) }
            : baseFilter
        )
          .select(
            "amountMinor paidAmountMinor remainingAmountMinor approvalStatus paymentStatus expenseDate categoryName"
          )
          .lean(),
        canSeeOrgExpenses
          ? ExpensePayment.find(baseFilter)
              .sort({ paidAt: -1 })
              .limit(80)
              .lean()
          : Promise.resolve([]),
        ExpenseCategory.find({ organizationId: orgObjId, status: "ACTIVE" })
          .sort({ name: 1 })
          .lean(),
        Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
      ]);

    const branchMap = new Map(
      branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
    );

    let totalExpensesMinor = 0;
    let pendingApprovalsCount = 0;
    let pendingApprovalsMinor = 0;
    let approvedMinor = 0;
    let paidMinor = 0;
    let unpaidApprovedMinor = 0;
    let todayExpensesMinor = 0;

    for (const e of allForSummary) {
      if (e.approvalStatus !== "REJECTED") totalExpensesMinor += e.amountMinor;
      if (e.approvalStatus === "PENDING") {
        pendingApprovalsCount += 1;
        pendingApprovalsMinor += e.amountMinor;
      }
      if (e.approvalStatus === "APPROVED") {
        approvedMinor += e.amountMinor;
        paidMinor += e.paidAmountMinor;
        unpaidApprovedMinor += e.remainingAmountMinor;
      }
      if (new Date(e.expenseDate) >= startOfToday && e.approvalStatus !== "REJECTED") {
        todayExpensesMinor += e.amountMinor;
      }
    }

    return NextResponse.json({
      canApprove: isAdmin || Boolean(ctx.modulePermissions.expense_approvals?.canApprove),
      canPay: isAdmin || Boolean(ctx.modulePermissions.expense_payments?.canCreate),
      summary: {
        totalExpensesMinor,
        pendingApprovalsCount,
        pendingApprovalsMinor,
        approvedMinor,
        paidMinor,
        unpaidApprovedMinor,
        todayExpensesMinor,
      },
      categories: categories.map((c) => ({
        id: c._id.toString(),
        name: c.name,
      })),
      expenses: expenses.map((e) => ({
        id: e._id.toString(),
        expenseNumber: e.expenseNumber,
        branchId: e.branchId.toString(),
        branchName: branchMap.get(e.branchId.toString()) ?? "Branch",
        categoryId: e.categoryId.toString(),
        categoryName: e.categoryName,
        title: e.title,
        description: e.description,
        amountMinor: e.amountMinor,
        paidAmountMinor: e.paidAmountMinor,
        remainingAmountMinor: e.remainingAmountMinor,
        expenseDate: e.expenseDate.toISOString(),
        receiptUrl: e.receiptUrl ?? null,
        submittedById: e.submittedBy.toString(),
        submittedByName: e.submittedByName,
        approvalStatus: e.approvalStatus,
        approvedByName: e.approvedByName,
        approvedAt: e.approvedAt ? e.approvedAt.toISOString() : null,
        approvalRemarks: e.approvalRemarks,
        paymentStatus: e.paymentStatus,
        createdAt: e.createdAt.toISOString(),
      })),
      paymentHistory: paymentHistory.map((p) => ({
        id: p._id.toString(),
        receiptNumber: p.receiptNumber,
        expenseNumber: p.expenseNumber,
        expenseTitle: p.expenseTitle,
        branchName: branchMap.get(p.branchId.toString()) ?? "Branch",
        amountMinor: p.amountMinor,
        paymentMethod: p.paymentMethod,
        paymentAccount: p.paymentAccount,
        paymentReference: p.paymentReference,
        paidAt: p.paidAt.toISOString(),
        recordedByName: p.recordedByName,
        notes: p.notes,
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
    const ctx = await requireAnyModuleAccess(
      ["my_expenses", "expense_approvals"],
      "canCreate"
    );
    await connectDB();

    const body = await request.json();
    const parsed = expenseCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid expense submission.",
        "VALIDATION_ERROR"
      );
    }

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);
    if (!Types.ObjectId.isValid(parsed.data.categoryId)) {
      throw new HttpError(400, "Invalid expense category.", "INVALID_CATEGORY");
    }

    const category = await ExpenseCategory.findOne({
      _id: new Types.ObjectId(parsed.data.categoryId),
      organizationId: orgObjId,
      status: "ACTIVE",
    }).lean();
    if (!category) {
      throw new HttpError(404, "Selected expense category not found.", "NOT_FOUND");
    }

    const amountMinor = toMinor(parsed.data.amount);
    const count = await Expense.countDocuments({ organizationId: orgObjId });
    const expenseNumber = await generateNextSequenceCode("EXP", count);

    const created = await Expense.create({
      organizationId: orgObjId,
      branchId: new Types.ObjectId(branchId),
      categoryId: category._id,
      categoryName: category.name,
      expenseNumber,
      title: parsed.data.title,
      description: parsed.data.description,
      amountMinor,
      paidAmountMinor: 0,
      remainingAmountMinor: amountMinor,
      expenseDate: parsed.data.expenseDate
        ? new Date(parsed.data.expenseDate)
        : new Date(),
      receiptUrl: parsed.data.receiptUrl || null,
      submittedBy: new Types.ObjectId(ctx.user.id),
      submittedByName: ctx.user.name,
      approvalStatus: "PENDING",
      paymentStatus: "UNPAID",
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "EXPENSE_SUBMITTED",
      entityType: "Expense",
      entityId: created._id.toString(),
      summary: `${ctx.user.name} submitted expense ${expenseNumber} (${created.title}, ${(
        amountMinor / 100
      ).toLocaleString()} ${ctx.organization.currency}).`,
    });

    return NextResponse.json(
      {
        expense: {
          id: created._id.toString(),
          expenseNumber: created.expenseNumber,
          approvalStatus: created.approvalStatus,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
