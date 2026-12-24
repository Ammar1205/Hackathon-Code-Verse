import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireModuleAccess,
} from "@/lib/tenant";
import { productUnitSchema } from "@/lib/validators-stage2";
import { ProductUnit } from "@/models";
import { writeAuditLog } from "@/services/audit.service";

export async function GET() {
  try {
    const ctx = await requireAnyModuleAccess(
      ["product_units", "products", "inventory_requests", "pos_terminal"],
      "canView"
    );
    await connectDB();
    const units = await ProductUnit.find({
      organizationId: new Types.ObjectId(ctx.organizationId),
    })
      .sort({ name: 1 })
      .lean();

    return NextResponse.json({
      units: units.map((u) => ({
        id: u._id.toString(),
        name: u.name,
        symbol: u.symbol,
        description: u.description,
        status: u.status,
        createdAt: u.createdAt.toISOString(),
        updatedAt: u.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("product_units", "canCreate");
    const body = await request.json();
    const parsed = productUnitSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid unit details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const unit = await ProductUnit.create({
      organizationId: new Types.ObjectId(ctx.organizationId),
      name: parsed.data.name,
      symbol: parsed.data.symbol,
      description: parsed.data.description,
      status: parsed.data.status,
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "UNIT_CREATED",
      entityType: "ProductUnit",
      entityId: unit._id.toString(),
      summary: `${ctx.user.name} created product unit "${unit.name}" (${unit.symbol}).`,
    });

    return NextResponse.json(
      {
        unit: {
          id: unit._id.toString(),
          name: unit.name,
          symbol: unit.symbol,
          description: unit.description,
          status: unit.status,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
