import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireOrgAdminWithModule } from "@/lib/tenant";
import { expenseCategorySchema } from "@/lib/validators-stage3";
import { Expense, ExpenseCategory } from "@/models";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdminWithModule(["expense_categories", "my_expenses", "expense_approvals", "expense_payments"]);
    await connectDB();

    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid category ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = expenseCategorySchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid category update.",
        "VALIDATION_ERROR"
      );
    }

    const updated = await ExpenseCategory.findOneAndUpdate(
      {
        _id: new Types.ObjectId(id),
        organizationId: new Types.ObjectId(ctx.organizationId),
      },
      { $set: parsed.data },
      { new: true }
    ).lean();

    if (!updated) {
      throw new HttpError(404, "Expense category not found.", "NOT_FOUND");
    }

    return NextResponse.json({
      category: {
        id: updated._id.toString(),
        name: updated.name,
        description: updated.description,
        status: updated.status,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireOrgAdminWithModule(["expense_categories", "my_expenses", "expense_approvals", "expense_payments"]);
    await connectDB();

    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid category ID.", "INVALID_ID");
    }

    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const inUse = await Expense.countDocuments({
      organizationId: orgObjId,
      categoryId: new Types.ObjectId(id),
    });
    if (inUse > 0) {
      throw new HttpError(
        409,
        "This category has existing expenses. Deactivate it instead of deleting.",
        "CATEGORY_IN_USE"
      );
    }

    const deleted = await ExpenseCategory.findOneAndDelete({
      _id: new Types.ObjectId(id),
      organizationId: orgObjId,
    }).lean();
    if (!deleted) {
      throw new HttpError(404, "Expense category not found.", "NOT_FOUND");
    }

    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
