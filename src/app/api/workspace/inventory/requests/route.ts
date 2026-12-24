import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireModuleAccess,
  resolveAuthorizedBranchFilter,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { inventoryRequestCreateSchema } from "@/lib/validators-stage2";
import {
  Branch,
  InventoryRequest,
  Product,
  ProductUnit,
  Vendor,
} from "@/models";
import { generateNextSequenceCode } from "@/services/inventory.service";
import { writeAuditLog } from "@/services/audit.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireModuleAccess("inventory_requests", "canView");
    await connectDB();

    const { searchParams } = new URL(request.url);
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );
    const status = searchParams.get("status");
    const priority = searchParams.get("priority");
    const search = searchParams.get("search")?.trim();

    const canReview =
      ctx.user.role === "ADMIN" ||
      ctx.user.role === "SUPER_ADMIN" ||
      Boolean(ctx.modulePermissions.inventory_requests?.canApprove);

    const filter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) filter.branchId = { $in: branchFilter };
    if (!canReview) {
      filter.requestedBy = new Types.ObjectId(ctx.user.id);
    }
    if (status && status !== "ALL") filter.status = status;
    if (priority && priority !== "ALL") filter.priority = priority;
    if (search) {
      filter.$or = [
        { requestNumber: { $regex: search, $options: "i" } },
        { productName: { $regex: search, $options: "i" } },
        { requestedByName: { $regex: search, $options: "i" } },
        { reason: { $regex: search, $options: "i" } },
      ];
    }

    const pendingCountFilter: Record<string, unknown> = {
      organizationId: orgObjId,
      status: "PENDING",
    };
    if (branchFilter) pendingCountFilter.branchId = { $in: branchFilter };
    if (!canReview) pendingCountFilter.requestedBy = new Types.ObjectId(ctx.user.id);

    const [requests, pendingCount, branches, vendors] = await Promise.all([
      InventoryRequest.find(filter).sort({ createdAt: -1 }).limit(150).lean(),
      InventoryRequest.countDocuments(pendingCountFilter),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
      Vendor.find({ organizationId: orgObjId }).select("_id name").lean(),
    ]);

    const branchMap = new Map(
      branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
    );
    const vendorMap = new Map(vendors.map((v) => [v._id.toString(), v.name]));

    return NextResponse.json({
      pendingCount,
      canReview,
      requests: requests.map((r) => ({
        id: r._id.toString(),
        requestNumber: r.requestNumber,
        branchId: r.branchId.toString(),
        branchName: branchMap.get(r.branchId.toString()) ?? "Branch",
        productId: r.productId ? r.productId.toString() : null,
        productName: r.productName,
        variationId: r.variationId ? r.variationId.toString() : null,
        variationName: r.variationName,
        requestedQuantity: r.requestedQuantity,
        receivedQuantity: r.receivedQuantity,
        unitId: r.unitId ? r.unitId.toString() : null,
        unitName: r.unitName,
        reason: r.reason,
        priority: r.priority,
        preferredVendorId: r.preferredVendorId
          ? r.preferredVendorId.toString()
          : null,
        preferredVendorName: r.preferredVendorId
          ? vendorMap.get(r.preferredVendorId.toString()) ?? null
          : null,
        requestedBy: r.requestedBy.toString(),
        requestedByName: r.requestedByName,
        status: r.status,
        adminRemarks: r.adminRemarks,
        reviewedByName: r.reviewedByName,
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
        fulfilledByName: r.fulfilledByName,
        fulfilledAt: r.fulfilledAt ? r.fulfilledAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("inventory_requests", "canCreate");
    const body = await request.json();
    const parsed = inventoryRequestCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid inventory request.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);

    let productId: Types.ObjectId | null = null;
    let productName = parsed.data.productName;
    let variationId: Types.ObjectId | null = null;
    let variationName = parsed.data.variationName || null;
    let unitId: Types.ObjectId | null = null;
    let unitName = parsed.data.unitName || "Unit";

    if (parsed.data.productId && Types.ObjectId.isValid(parsed.data.productId)) {
      const product = await Product.findOne({
        _id: new Types.ObjectId(parsed.data.productId),
        organizationId: orgObjId,
      }).lean();
      if (product) {
        productId = product._id;
        productName = product.name;
        unitId = product.unitId;
        if (parsed.data.variationId) {
          const v = product.variations.find(
            (item) => item._id.toString() === parsed.data.variationId
          );
          if (v) {
            variationId = v._id;
            variationName = v.name;
            if (v.unitId) unitId = v.unitId;
          }
        }
      }
    }

    if (parsed.data.unitId && Types.ObjectId.isValid(parsed.data.unitId)) {
      unitId = new Types.ObjectId(parsed.data.unitId);
    }
    if (unitId) {
      const unitDoc = await ProductUnit.findOne({
        _id: unitId,
        organizationId: orgObjId,
      })
        .select("name symbol")
        .lean();
      if (unitDoc) unitName = `${unitDoc.name} (${unitDoc.symbol})`;
    }

    let preferredVendorId: Types.ObjectId | null = null;
    if (
      parsed.data.preferredVendorId &&
      Types.ObjectId.isValid(parsed.data.preferredVendorId)
    ) {
      const vendor = await Vendor.findOne({
        _id: new Types.ObjectId(parsed.data.preferredVendorId),
        organizationId: orgObjId,
      })
        .select("_id")
        .lean();
      if (vendor) preferredVendorId = vendor._id;
    }

    const count = await InventoryRequest.countDocuments({
      organizationId: orgObjId,
    });
    const requestNumber = await generateNextSequenceCode("REQ", count);

    const created = await InventoryRequest.create({
      organizationId: orgObjId,
      branchId: new Types.ObjectId(branchId),
      requestNumber,
      productId,
      productName,
      variationId,
      variationName,
      requestedQuantity: parsed.data.requestedQuantity,
      unitId,
      unitName,
      reason: parsed.data.reason,
      priority: parsed.data.priority,
      preferredVendorId,
      requestedBy: new Types.ObjectId(ctx.user.id),
      requestedByName: ctx.user.name,
      status: "PENDING",
    });

    await writeAuditLog({
      organizationId: ctx.organizationId,
      branchId,
      actorId: ctx.user.id,
      actorName: ctx.user.name,
      actorRole: ctx.user.role,
      action: "INVENTORY_REQUEST_CREATED",
      entityType: "InventoryRequest",
      entityId: created._id.toString(),
      summary: `${ctx.user.name} submitted inventory request ${created.requestNumber} (${productName} x${created.requestedQuantity}).`,
    });

    return NextResponse.json(
      { id: created._id.toString(), requestNumber: created.requestNumber },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
