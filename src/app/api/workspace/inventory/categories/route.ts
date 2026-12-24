import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireModuleAccess,
} from "@/lib/tenant";
import { productCategorySchema } from "@/lib/validators-stage2";
import { Product, ProductCategory } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function GET() {
  try {
    const ctx = await requireAnyModuleAccess(
      ["product_categories", "products", "pos_terminal", "digital_menu"],
      "canView"
    );
    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);

    const [categories, counts] = await Promise.all([
      ProductCategory.find({ organizationId: orgObjId }).sort({ name: 1 }).lean(),
      Product.aggregate([
        { $match: { organizationId: orgObjId } },
        { $group: { _id: "$categoryId", count: { $sum: 1 } } },
      ]),
    ]);

    const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));

    return NextResponse.json({
      categories: categories.map((c) => ({
        id: c._id.toString(),
        name: c.name,
        description: c.description,
        imageUrl: c.imageUrl,
        status: c.status,
        productsCount: countMap.get(c._id.toString()) ?? 0,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("product_categories", "canCreate");
    const body = await request.json();
    const parsed = productCategorySchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid category details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const category = await ProductCategory.create({
      organizationId: new Types.ObjectId(ctx.organizationId),
      name: parsed.data.name,
      description: parsed.data.description,
      imageUrl: parsed.data.imageUrl ?? null,
      status: parsed.data.status,
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "CATEGORY_CREATED",
      entityType: "ProductCategory",
      entityId: category._id.toString(),
      summary: `${ctx.user.name} created product category "${category.name}".`,
    });

    return NextResponse.json(
      {
        category: {
          id: category._id.toString(),
          name: category.name,
          description: category.description,
          imageUrl: category.imageUrl,
          status: category.status,
          productsCount: 0,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
