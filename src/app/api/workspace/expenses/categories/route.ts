import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireOrgAdminWithModule,
} from "@/lib/tenant";
import { expenseCategorySchema } from "@/lib/validators-stage3";
import { Expense, ExpenseCategory } from "@/models";
import { ensureDefaultExpenseCategories } from "@/services/expense.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET() {
  try {
    const ctx = await requireAnyModuleAccess(
      [
        "my_expenses",
        "expense_approvals",
        "expense_payments",
        "expense_categories",
      ],
      "canView"
    );
    await connectDB();
    await ensureDefaultExpenseCategories(ctx.organizationId);

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const [categories, counts] = await Promise.all([
      ExpenseCategory.find({ organizationId: orgObjId })
        .sort({ isSystem: -1, name: 1 })
        .lean(),
      Expense.aggregate([
        { $match: { organizationId: orgObjId } },
        {
          $group: {
            _id: "$categoryId",
            count: { $sum: 1 },
            totalMinor: { $sum: "$amountMinor" },
          },
        },
      ]),
    ]);

    const countMap = new Map(
      counts.map((c: { _id: Types.ObjectId; count: number; totalMinor: number }) => [
        c._id.toString(),
        { count: c.count, totalMinor: c.totalMinor },
      ])
    );

    return NextResponse.json({
      categories: categories.map((c) => {
        const stats = countMap.get(c._id.toString()) ?? { count: 0, totalMinor: 0 };
        return {
          id: c._id.toString(),
          name: c.name,
          description: c.description,
          isSystem: c.isSystem,
          status: c.status,
          expenseCount: stats.count,
          totalAmountMinor: stats.totalMinor,
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireOrgAdminWithModule(["expense_categories", "my_expenses", "expense_approvals", "expense_payments"]);
    await connectDB();

    const body = await request.json();
    const parsed = expenseCategorySchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid expense category.",
        "VALIDATION_ERROR"
      );
    }

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const created = await ExpenseCategory.create({
      organizationId: orgObjId,
      name: parsed.data.name,
      description: parsed.data.description,
      status: parsed.data.status,
      isSystem: false,
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "EXPENSE_CATEGORY_CREATED",
      entityType: "ExpenseCategory",
      entityId: created._id.toString(),
      summary: `Created expense category "${created.name}".`,
    });

    return NextResponse.json(
      {
        category: {
          id: created._id.toString(),
          name: created.name,
          description: created.description,
          status: created.status,
          isSystem: created.isSystem,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
