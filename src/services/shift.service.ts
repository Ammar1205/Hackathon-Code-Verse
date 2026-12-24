import { Types } from "mongoose";
import { Order, OrderDraft, Shift } from "@/models";
import { HttpError, type TenantContext } from "@/lib/tenant";
import { toMinor } from "@/lib/money";
import { generateNextSequenceCode } from "@/services/inventory.service";
import { writeAuditLog } from "@/services/audit.service";

export async function getActiveShift(organizationId: string, branchId: string) {
  return Shift.findOne({
    organizationId: new Types.ObjectId(organizationId),
    branchId: new Types.ObjectId(branchId),
    status: "OPEN",
  }).lean();
}

export async function openBranchShift(
  ctx: TenantContext,
  input: { branchId: string; openingCash: number; openingNotes?: string }
) {
  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const branchObjId = new Types.ObjectId(input.branchId);

  const existing = await Shift.findOne({
    organizationId: orgObjId,
    branchId: branchObjId,
    status: "OPEN",
  }).lean();

  if (existing) {
    throw new HttpError(
      409,
      `An active shift (${existing.shiftNumber}) is already open for this branch.`,
      "SHIFT_ALREADY_OPEN"
    );
  }

  const count = await Shift.countDocuments({ organizationId: orgObjId });
  const shiftNumber = await generateNextSequenceCode("SHF", count);
  const openingCashMinor = toMinor(input.openingCash);

  const shift = await Shift.create({
    organizationId: orgObjId,
    branchId: branchObjId,
    shiftNumber,
    status: "OPEN",
    openedBy: new Types.ObjectId(ctx.user.id),
    openedByName: ctx.user.name,
    openedAt: new Date(),
    openingCashMinor,
    openingNotes: input.openingNotes || "",
    expectedCashMinor: openingCashMinor,
  });

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: input.branchId,
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "SHIFT_OPENED",
    entityType: "Shift",
    entityId: shift._id.toString(),
    summary: `${ctx.user.name} opened shift ${shift.shiftNumber}.`,
  });

  return shift;
}

export async function computeShiftLiveTotals(
  organizationId: string,
  shiftId: string,
  branchId: string,
  openingCashMinor: number
) {
  const orgObjId = new Types.ObjectId(organizationId);
  const shiftObjId = new Types.ObjectId(shiftId);
  const branchObjId = new Types.ObjectId(branchId);

  const [ordersAgg, activeDraftsCount] = await Promise.all([
    Order.aggregate([
      {
        $match: {
          organizationId: orgObjId,
          shiftId: shiftObjId,
          status: "COMPLETED",
        },
      },
      {
        $group: {
          _id: null,
          totalSalesMinor: { $sum: "$totalMinor" },
          totalOrders: { $sum: 1 },
          totalDiscountsMinor: { $sum: "$discountAmountMinor" },
          cashSalesMinor: {
            $sum: {
              $cond: [{ $eq: ["$paymentMethod", "CASH"] }, "$totalMinor", 0],
            },
          },
          cardSalesMinor: {
            $sum: {
              $cond: [{ $eq: ["$paymentMethod", "CARD"] }, "$totalMinor", 0],
            },
          },
          creditSalesMinor: {
            $sum: {
              $cond: [{ $eq: ["$paymentMethod", "CREDIT"] }, "$totalMinor", 0],
            },
          },
          emiSalesMinor: {
            $sum: {
              $cond: [{ $eq: ["$paymentMethod", "EMI"] }, "$totalMinor", 0],
            },
          },
        },
      },
    ]),
    OrderDraft.countDocuments({
      organizationId: orgObjId,
      branchId: branchObjId,
      status: "ACTIVE",
    }),
  ]);

  const agg = ordersAgg[0] ?? {
    totalSalesMinor: 0,
    totalOrders: 0,
    totalDiscountsMinor: 0,
    cashSalesMinor: 0,
    cardSalesMinor: 0,
    creditSalesMinor: 0,
    emiSalesMinor: 0,
  };

  const averageOrderValueMinor =
    agg.totalOrders > 0 ? Math.round(agg.totalSalesMinor / agg.totalOrders) : 0;
  const expectedCashMinor = openingCashMinor + agg.cashSalesMinor;

  return {
    ...agg,
    averageOrderValueMinor,
    expectedCashMinor,
    activeDraftsCount,
  };
}

export async function closeBranchShift(
  ctx: TenantContext,
  shiftId: string,
  input: {
    actualCountedCash: number;
    closingNotes?: string;
    carryForwardDrafts?: boolean;
  }
) {
  if (!Types.ObjectId.isValid(shiftId)) {
    throw new HttpError(400, "Invalid shift ID.", "INVALID_ID");
  }

  const orgObjId = new Types.ObjectId(ctx.organizationId);
  const shift = await Shift.findOne({
    _id: new Types.ObjectId(shiftId),
    organizationId: orgObjId,
  });

  if (!shift) {
    throw new HttpError(404, "Shift not found.", "NOT_FOUND");
  }

  if (shift.status === "CLOSED") {
    throw new HttpError(
      400,
      "This shift is already closed. Closed shift totals cannot be modified.",
      "SHIFT_ALREADY_CLOSED"
    );
  }

  // Enforce branch scope for team members
  if (
    ctx.user.role === "TEAM_MEMBER" &&
    ctx.user.branchIds.length > 0 &&
    !ctx.user.branchIds.includes(shift.branchId.toString())
  ) {
    throw new HttpError(403, "You are not authorized for this branch shift.", "FORBIDDEN");
  }

  const live = await computeShiftLiveTotals(
    ctx.organizationId,
    shift._id.toString(),
    shift.branchId.toString(),
    shift.openingCashMinor
  );

  if (live.activeDraftsCount > 0 && !input.carryForwardDrafts) {
    throw new HttpError(
      409,
      `There are ${live.activeDraftsCount} outstanding active draft order(s) for this branch. Resolve them or confirm carrying them forward before closing the shift.`,
      "OUTSTANDING_DRAFTS"
    );
  }

  const actualCountedCashMinor = toMinor(input.actualCountedCash);
  const cashDifferenceMinor = actualCountedCashMinor - live.expectedCashMinor;

  shift.status = "CLOSED";
  shift.closedBy = new Types.ObjectId(ctx.user.id);
  shift.closedByName = ctx.user.name;
  shift.closedAt = new Date();
  shift.closingNotes = input.closingNotes || "";
  shift.expectedCashMinor = live.expectedCashMinor;
  shift.actualCountedCashMinor = actualCountedCashMinor;
  shift.cashDifferenceMinor = cashDifferenceMinor;
  shift.runningSalesMinor = live.totalSalesMinor;
  shift.runningOrdersCount = live.totalOrders;
  shift.runningCashSalesMinor = live.cashSalesMinor;
  shift.runningCardSalesMinor = live.cardSalesMinor;
  shift.runningCreditSalesMinor = live.creditSalesMinor;
  shift.runningEmiSalesMinor = live.emiSalesMinor;
  shift.runningDiscountsMinor = live.totalDiscountsMinor;
  shift.closingReport = {
    totalSalesMinor: live.totalSalesMinor,
    totalOrders: live.totalOrders,
    cashSalesMinor: live.cashSalesMinor,
    cardSalesMinor: live.cardSalesMinor,
    creditSalesMinor: live.creditSalesMinor,
    emiSalesMinor: live.emiSalesMinor,
    totalDiscountsMinor: live.totalDiscountsMinor,
    averageOrderValueMinor: live.averageOrderValueMinor,
    carriedForwardDraftCount: live.activeDraftsCount,
  };

  await shift.save();

  // If drafts are explicitly carried forward, detach them from the closed shift
  if (live.activeDraftsCount > 0 && input.carryForwardDrafts) {
    await OrderDraft.updateMany(
      {
        organizationId: orgObjId,
        branchId: shift.branchId,
        status: "ACTIVE",
        shiftId: shift._id,
      },
      { $set: { shiftId: null } }
    );
  }

  await writeAuditLog({
    organizationId: ctx.organizationId,
    branchId: shift.branchId.toString(),
    actorId: ctx.user.id,
    actorName: ctx.user.name,
    actorRole: ctx.user.role,
    action: "SHIFT_CLOSED",
    entityType: "Shift",
    entityId: shift._id.toString(),
    summary: `${ctx.user.name} closed shift ${shift.shiftNumber} (${live.totalOrders} orders).`,
  });

  return shift;
}
