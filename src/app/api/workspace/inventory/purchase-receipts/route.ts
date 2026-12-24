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
import { purchaseReceiptCreateSchema } from "@/lib/validators-stage2";
import { Branch, PurchaseReceipt } from "@/models";
import { createPurchaseReceipt } from "@/services/vendor.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireModuleAccess("vendors", "canView");
    await connectDB();

    const { searchParams } = new URL(request.url);
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchFilter = await resolveAuthorizedBranchFilter(
      ctx,
      searchParams.get("branchId")
    );
    const vendorId = searchParams.get("vendorId");

    const filter: Record<string, unknown> = { organizationId: orgObjId };
    if (branchFilter) filter.branchId = { $in: branchFilter };
    if (vendorId && Types.ObjectId.isValid(vendorId)) {
      filter.vendorId = new Types.ObjectId(vendorId);
    }

    const [receipts, branches] = await Promise.all([
      PurchaseReceipt.find(filter).sort({ createdAt: -1 }).limit(100).lean(),
      Branch.find({ organizationId: orgObjId }).select("_id name code").lean(),
    ]);

    const branchMap = new Map(
      branches.map((b) => [b._id.toString(), `${b.name} (${b.code})`])
    );

    return NextResponse.json({
      receipts: receipts.map((r) => ({
        id: r._id.toString(),
        vendorId: r.vendorId.toString(),
        vendorName: r.vendorName,
        branchId: r.branchId.toString(),
        branchName: branchMap.get(r.branchId.toString()) ?? "Branch",
        receiptReference: r.receiptReference,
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

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("vendors", "canCreate");
    const body = await request.json();
    const parsed = purchaseReceiptCreateSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid purchase receipt.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);
    const receipt = await createPurchaseReceipt(ctx, {
      ...parsed.data,
      branchId,
    });

    return NextResponse.json(
      {
        id: receipt._id.toString(),
        receiptReference: receipt.receiptReference,
        status: receipt.status,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
