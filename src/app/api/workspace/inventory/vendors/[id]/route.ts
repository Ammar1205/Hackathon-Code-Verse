import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import { handleApiError, HttpError, requireModuleAccess } from "@/lib/tenant";
import { vendorInputSchema } from "@/lib/validators-stage2";
import { Branch, PurchaseReceipt, Vendor } from "@/models";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireModuleAccess("vendors", "canView");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid vendor ID.", "INVALID_ID");
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const vendorObjId = new Types.ObjectId(id);

    const [vendor, receipts, branches] = await Promise.all([
      Vendor.findOne({ _id: vendorObjId, organizationId: orgObjId }).lean(),
      PurchaseReceipt.find({
        organizationId: orgObjId,
        vendorId: vendorObjId,
      })
        .sort({ receiptDate: -1, createdAt: -1 })
        .lean(),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
    ]);

    if (!vendor) {
      throw new HttpError(404, "Vendor not found.", "NOT_FOUND");
    }

    const branchMap = new Map(
      branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
    );

    let totalPurchaseMinor = 0;
    const suppliedProductsMap = new Map<
      string,
      { productName: string; sku: string; totalQty: number; lastPriceMinor: number }
    >();

    for (const r of receipts) {
      if (r.status === "CONFIRMED") {
        totalPurchaseMinor += r.totalAmountMinor;
      }
      for (const item of r.items) {
        const key = `${item.productId.toString()}::${item.sku}`;
        const existing = suppliedProductsMap.get(key);
        if (existing) {
          existing.totalQty += item.quantity;
        } else {
          suppliedProductsMap.set(key, {
            productName: item.variationName
              ? `${item.productName} (${item.variationName})`
              : item.productName,
            sku: item.sku,
            totalQty: item.quantity,
            lastPriceMinor: item.purchasePriceMinor,
          });
        }
      }
    }

    return NextResponse.json({
      vendor: {
        id: vendor._id.toString(),
        name: vendor.name,
        companyName: vendor.companyName,
        phone: vendor.phone,
        email: vendor.email,
        address: vendor.address,
        contactPerson: vendor.contactPerson,
        notes: vendor.notes,
        outstandingBalanceMinor: vendor.outstandingBalanceMinor,
        totalPurchaseMinor,
        status: vendor.status,
        createdAt: vendor.createdAt.toISOString(),
      },
      suppliedProducts: Array.from(suppliedProductsMap.values()),
      receipts: receipts.map((r) => ({
        id: r._id.toString(),
        receiptReference: r.receiptReference,
        branchId: r.branchId.toString(),
        branchName: branchMap.get(r.branchId.toString()) ?? "Branch",
        receiptDate: r.receiptDate.toISOString(),
        items: r.items.map((i) => ({
          productId: i.productId.toString(),
          productName: i.productName,
          variationName: i.variationName,
          sku: i.sku,
          quantity: i.quantity,
          purchasePriceMinor: i.purchasePriceMinor,
          lineTotalMinor: i.lineTotalMinor,
        })),
        totalAmountMinor: r.totalAmountMinor,
        paidAmountMinor: r.paidAmountMinor,
        paymentStatus: r.paymentStatus,
        status: r.status,
        confirmedAt: r.confirmedAt ? r.confirmedAt.toISOString() : null,
        confirmedByName: r.confirmedByName,
        financialEventRef: r.financialEventRef,
        notes: r.notes,
        createdByName: r.createdByName,
        createdAt: r.createdAt.toISOString(),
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
    const ctx = await requireModuleAccess("vendors", "canEdit");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid vendor ID.", "INVALID_ID");
    }

    const body = await request.json();
    const parsed = vendorInputSchema.partial().safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid vendor update.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const updated = await Vendor.findOneAndUpdate(
      {
        _id: new Types.ObjectId(id),
        organizationId: new Types.ObjectId(ctx.organizationId),
      },
      { $set: parsed.data },
      { new: true }
    ).lean();
    if (!updated) {
      throw new HttpError(404, "Vendor not found.", "NOT_FOUND");
    }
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
    const ctx = await requireModuleAccess("vendors", "canDelete");
    const { id } = await context.params;
    if (!Types.ObjectId.isValid(id)) {
      throw new HttpError(400, "Invalid vendor ID.", "INVALID_ID");
    }

    await connectDB();
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const hasReceipts = await PurchaseReceipt.countDocuments({
      organizationId: orgObjId,
      vendorId: new Types.ObjectId(id),
    });
    if (hasReceipts > 0) {
      throw new HttpError(
        409,
        "Vendors with purchase receipts cannot be deleted. Mark them inactive instead.",
        "VENDOR_HAS_HISTORY"
      );
    }

    const deleted = await Vendor.findOneAndDelete({
      _id: new Types.ObjectId(id),
      organizationId: orgObjId,
    }).lean();
    if (!deleted) {
      throw new HttpError(404, "Vendor not found.", "NOT_FOUND");
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return handleApiError(err);
  }
}
