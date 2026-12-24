import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { connectDB } from "@/lib/db";
import {
  handleApiError,
  HttpError,
  requireAnyModuleAccess,
  requireModuleAccess,
  resolveAuthorizedBranchId,
} from "@/lib/tenant";
import { openShiftSchema } from "@/lib/validators-stage2";
import { Branch, Shift } from "@/models";
import {
  computeShiftLiveTotals,
  openBranchShift,
} from "@/services/shift.service";

export async function GET(request: Request) {
  try {
    const ctx = await requireAnyModuleAccess(
      ["shift_management", "pos_terminal", "order_desk"],
      "canView"
    );
    await connectDB();

    const { searchParams } = new URL(request.url);
    const branchId = await resolveAuthorizedBranchId(
      ctx,
      searchParams.get("branchId")
    );
    const orgObjId = new Types.ObjectId(ctx.organizationId);
    const branchObjId = new Types.ObjectId(branchId);

    const [activeShift, previousShifts, branch] = await Promise.all([
      Shift.findOne({
        organizationId: orgObjId,
        branchId: branchObjId,
        status: "OPEN",
      }).lean(),
      Shift.find({
        organizationId: orgObjId,
        branchId: branchObjId,
        status: "CLOSED",
      })
        .sort({ closedAt: -1 })
        .limit(25)
        .lean(),
      Branch.findById(branchObjId).select("_id name code").lean(),
    ]);

    let activeShiftSummary = null;
    if (activeShift) {
      const live = await computeShiftLiveTotals(
        ctx.organizationId,
        activeShift._id.toString(),
        branchId,
        activeShift.openingCashMinor
      );
      activeShiftSummary = {
        id: activeShift._id.toString(),
        shiftNumber: activeShift.shiftNumber,
        branchId,
        branchName: branch ? `${branch.name} (${branch.code})` : "Branch",
        status: activeShift.status,
        openedByName: activeShift.openedByName,
        openedAt: activeShift.openedAt.toISOString(),
        openingCashMinor: activeShift.openingCashMinor,
        openingNotes: activeShift.openingNotes,
        ...live,
      };
    }

    return NextResponse.json({
      branchId,
      branchName: branch ? `${branch.name} (${branch.code})` : "Branch",
      activeShift: activeShiftSummary,
      previousShifts: previousShifts.map((s) => ({
        id: s._id.toString(),
        shiftNumber: s.shiftNumber,
        branchId: s.branchId.toString(),
        status: s.status,
        openedByName: s.openedByName,
        openedAt: s.openedAt.toISOString(),
        openingCashMinor: s.openingCashMinor,
        closedByName: s.closedByName,
        closedAt: s.closedAt ? s.closedAt.toISOString() : null,
        closingNotes: s.closingNotes,
        expectedCashMinor: s.expectedCashMinor,
        actualCountedCashMinor: s.actualCountedCashMinor,
        cashDifferenceMinor: s.cashDifferenceMinor,
        closingReport: s.closingReport,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireModuleAccess("shift_management", "canCreate");
    const body = await request.json();
    const parsed = openShiftSchema.safeParse(body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        parsed.error.issues[0]?.message || "Invalid shift details.",
        "VALIDATION_ERROR"
      );
    }

    await connectDB();
    const branchId = await resolveAuthorizedBranchId(ctx, parsed.data.branchId);
    const shift = await openBranchShift(ctx, {
      branchId,
      openingCash: parsed.data.openingCash,
      openingNotes: parsed.data.openingNotes,
    });

    return NextResponse.json(
      { id: shift._id.toString(), shiftNumber: shift.shiftNumber },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
