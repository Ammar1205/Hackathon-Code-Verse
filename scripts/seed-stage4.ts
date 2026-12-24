import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import {
  AuditLog,
  FinancialEvent,
  Order,
  Product,
  Shift,
  User,
  UserModuleAccess,
} from "../src/models";
import { toMinor } from "../src/lib/money";
import {
  ensureDefaultChartOfAccounts,
  postFinancialEventToJournal,
  postJournalEntry,
} from "../src/services/finance.service";
import { emitFinancialEvent } from "../src/services/financial-event.service";

interface SeedStage4Params {
  restaurantOrgId: mongoose.Types.ObjectId;
  restaurantMainBranchId: mongoose.Types.ObjectId;
  restaurantSecondBranchId: mongoose.Types.ObjectId;
  restaurantAdminId: mongoose.Types.ObjectId;
  restaurantAdminName: string;
  retailOrgId: mongoose.Types.ObjectId;
  retailBranchId: mongoose.Types.ObjectId;
  retailAdminId: mongoose.Types.ObjectId;
  retailAdminName: string;
  retailCashierPassword: string;
}

/**
 * Idempotent Stage 04 Demo Seeder:
 * 1. Seeds 30-day realistic sales spread for Ozorko Demo Restaurant so dashboard & report charts look rich.
 * 2. Seeds Opening Capital + Inventory Equity balance and posts ALL FinancialEvents into balanced double-entry JournalEntries.
 * 3. Seeds Retail Cashier & Inventory Staff users + completed retail sales for Metro Mart Express (POS + Inventory only).
 */
export async function seedStage4DemoData(params: SeedStage4Params) {
  const {
    restaurantOrgId,
    restaurantMainBranchId,
    restaurantSecondBranchId,
    restaurantAdminId,
    restaurantAdminName,
    retailOrgId,
    retailBranchId,
    retailCashierPassword,
  } = params;

  const orgIdStr = restaurantOrgId.toString();
  const coaMap = await ensureDefaultChartOfAccounts(orgIdStr);
  const cashAcct = coaMap.get("1010");
  const bankAcct = coaMap.get("1020");
  const invAcct = coaMap.get("1200");
  const capAcct = coaMap.get("3010");

  // 1. Seed Opening Capital & Initial Inventory Balance (31 days ago) — Balanced!
  if (cashAcct && bankAcct && invAcct && capAcct) {
    await postJournalEntry({
      organizationId: orgIdStr,
      branchId: restaurantMainBranchId.toString(),
      sourceEventRef: "SEED_OPENING_CAPITAL_V1",
      transactionDate: new Date(Date.now() - 31 * 86400000),
      description: "Opening business capital, bank float & initial inventory valuation",
      sourceModule: "transactions",
      eventType: "OPENING_BALANCE",
      lines: [
        { accountId: cashAcct._id.toString(), debitMinor: toMinor(250000), creditMinor: 0, memo: "Opening cash float" },
        { accountId: bankAcct._id.toString(), debitMinor: toMinor(850000), creditMinor: 0, memo: "Opening operating bank balance" },
        { accountId: invAcct._id.toString(), debitMinor: toMinor(400000), creditMinor: 0, memo: "Opening stock valuation" },
        { accountId: capAcct._id.toString(), debitMinor: 0, creditMinor: toMinor(1500000), memo: "Owner invested capital" },
      ],
      createdBy: restaurantAdminId.toString(),
      createdByName: restaurantAdminName,
    });
  }

  // 2. Seed 12 spread-out historical orders over the last 30 days for rich 30-day charts
  const restShift = await Shift.findOne({ organizationId: restaurantOrgId }).lean();
  const restProducts = await Product.find({
    organizationId: restaurantOrgId,
    hasVariations: false,
  })
    .limit(4)
    .lean();

  if (restShift && restProducts.length > 0) {
    const spreadDays = [27, 24, 21, 18, 15, 12, 9, 7, 5, 3, 2, 1];
    for (let i = 0; i < spreadDays.length; i++) {
      const orderNum = `ORD-30D-${String(i + 1).padStart(3, "0")}`;
      const existing = await Order.findOne({
        organizationId: restaurantOrgId,
        orderNumber: orderNum,
      }).lean();
      if (existing) continue;

      const prod = restProducts[i % restProducts.length];
      const qty = 2 + (i % 4);
      const branchId = i % 3 === 0 ? restaurantSecondBranchId : restaurantMainBranchId;
      const pm = i % 2 === 0 ? "CASH" : "CARD";
      const lineTotalMinor = prod.salePriceMinor * qty;
      const cogsMinor = prod.purchasePriceMinor * qty;
      const orderDate = new Date(Date.now() - spreadDays[i] * 86400000);

      const createdOrder = await Order.create({
        organizationId: restaurantOrgId,
        branchId,
        shiftId: restShift._id,
        orderNumber: orderNum,
        idempotencyKey: `seed-30d-${orderNum}`,
        orderType: i % 3 === 0 ? "TAKE_AWAY" : "DINE_IN",
        cashierId: restaurantAdminId,
        cashierName: restaurantAdminName,
        items: [
          {
            productId: prod._id,
            productName: prod.name,
            variationId: null,
            variationName: null,
            sku: prod.sku,
            categoryId: prod.categoryId,
            categoryName: "Menu",
            unitSymbol: "pcs",
            quantity: qty,
            unitPriceMinor: prod.salePriceMinor,
            purchasePriceMinor: prod.purchasePriceMinor,
            lineTotalMinor,
          },
        ],
        itemCount: qty,
        subtotalMinor: lineTotalMinor,
        discountAmountMinor: 0,
        totalMinor: lineTotalMinor,
        paymentMethod: pm,
        cashReceivedMinor: pm === "CASH" ? lineTotalMinor : null,
        changeAmountMinor: pm === "CASH" ? 0 : null,
        status: "COMPLETED",
        createdAt: orderDate,
        updatedAt: orderDate,
      });

      await emitFinancialEvent({
        organizationId: orgIdStr,
        branchId: branchId.toString(),
        eventRef: `${pm}_SALE:${createdOrder._id.toString()}`,
        eventType: pm === "CASH" ? "CASH_SALE" : "CARD_SALE",
        sourceModule: "pos_terminal",
        sourceRecordId: createdOrder._id.toString(),
        sourceReference: orderNum,
        amountMinor: lineTotalMinor,
        currency: "PKR",
        paymentMethod: pm,
        recordedBy: restaurantAdminId.toString(),
        recordedByName: restaurantAdminName,
        notes: `Demo POS sale ${orderNum}`,
        occurredAt: orderDate,
      });

      if (cogsMinor > 0) {
        await emitFinancialEvent({
          organizationId: orgIdStr,
          branchId: branchId.toString(),
          eventRef: `COGS_RECORDED:${createdOrder._id.toString()}`,
          eventType: "COGS_RECORDED",
          sourceModule: "pos_terminal",
          sourceRecordId: createdOrder._id.toString(),
          sourceReference: orderNum,
          amountMinor: cogsMinor,
          currency: "PKR",
          recordedBy: restaurantAdminId.toString(),
          recordedByName: restaurantAdminName,
          notes: `Inventory cost of goods sold for ${orderNum}`,
          occurredAt: orderDate,
        });
      }
    }
  }

  // 3. Reconcile ALL unposted FinancialEvents for Ozorko Demo Restaurant into balanced JournalEntries
  const unposted = await FinancialEvent.find({
    organizationId: restaurantOrgId,
    journalPosted: { $ne: true },
  })
    .sort({ occurredAt: 1 })
    .lean();

  for (const ev of unposted) {
    await postFinancialEventToJournal(ev);
  }

  // 4. Organization B (Metro Mart Express — strictly POS + Inventory):
  //    Add Retail Cashier & Inventory Staff logins + completed retail sales
  const hash = await bcrypt.hash(retailCashierPassword, 10);

  const retailCashier = await User.findOneAndUpdate(
    { username: "metro.cashier" },
    {
      $setOnInsert: {
        name: "Hassan Raza (Cashier)",
        username: "metro.cashier",
        email: "cashier@metromart.demo",
        passwordHash: hash,
        role: "TEAM_MEMBER",
        organizationId: retailOrgId,
        branchIds: [retailBranchId],
        status: "ACTIVE",
        tokenVersion: 0,
      },
    },
    { upsert: true, new: true }
  );

  await UserModuleAccess.bulkWrite(
    (["pos_terminal", "shift_management", "order_desk", "order_drafts"] as const).map(
      (moduleId) => ({
        updateOne: {
          filter: { organizationId: retailOrgId, userId: retailCashier._id, moduleId },
          update: {
            $set: {
              canView: true,
              canCreate: true,
              canEdit: moduleId === "order_drafts",
              canDelete: false,
              canApprove: false,
            },
          },
          upsert: true,
        },
      })
    )
  );

  const retailInvStaff = await User.findOneAndUpdate(
    { username: "metro.inventory" },
    {
      $setOnInsert: {
        name: "Saima Arif (Inventory Clerk)",
        username: "metro.inventory",
        email: "inventory@metromart.demo",
        passwordHash: hash,
        role: "TEAM_MEMBER",
        organizationId: retailOrgId,
        branchIds: [retailBranchId],
        status: "ACTIVE",
        tokenVersion: 0,
      },
    },
    { upsert: true, new: true }
  );

  await UserModuleAccess.bulkWrite(
    (["products", "stock_movements", "inventory_requests"] as const).map(
      (moduleId) => ({
        updateOne: {
          filter: { organizationId: retailOrgId, userId: retailInvStaff._id, moduleId },
          update: {
            $set: {
              canView: true,
              canCreate: moduleId === "inventory_requests",
              canEdit: false,
              canDelete: false,
              canApprove: false,
            },
          },
          upsert: true,
        },
      })
    )
  );

  // Completed retail sales for Metro Mart Express (no Finance module enabled, so no journals forced)
  const retailShift = await Shift.findOne({ organizationId: retailOrgId }).lean();
  const retailProds = await Product.find({
    organizationId: retailOrgId,
    hasVariations: false,
  })
    .limit(3)
    .lean();

  if (retailShift && retailProds.length > 0) {
    for (let i = 0; i < 4; i++) {
      const num = `ORD-MTR-${String(i + 1).padStart(3, "0")}`;
      const exists = await Order.findOne({
        organizationId: retailOrgId,
        orderNumber: num,
      }).lean();
      if (exists) continue;
      const p = retailProds[i % retailProds.length];
      const qty = 3 + i;
      const totalMinor = p.salePriceMinor * qty;
      const dt = new Date(Date.now() - (i + 1) * 2 * 86400000);
      await Order.create({
        organizationId: retailOrgId,
        branchId: retailBranchId,
        shiftId: retailShift._id,
        orderNumber: num,
        idempotencyKey: `seed-${num}`,
        orderType: "GENERAL_SALE",
        cashierId: retailCashier._id,
        cashierName: retailCashier.name,
        items: [
          {
            productId: p._id,
            productName: p.name,
            variationId: null,
            variationName: null,
            sku: p.sku,
            categoryId: p.categoryId,
            categoryName: "Retail",
            unitSymbol: "pcs",
            quantity: qty,
            unitPriceMinor: p.salePriceMinor,
            purchasePriceMinor: p.purchasePriceMinor,
            lineTotalMinor: totalMinor,
          },
        ],
        itemCount: qty,
        subtotalMinor: totalMinor,
        discountAmountMinor: 0,
        totalMinor,
        paymentMethod: i % 2 === 0 ? "CASH" : "CARD",
        cashReceivedMinor: i % 2 === 0 ? totalMinor : null,
        changeAmountMinor: i % 2 === 0 ? 0 : null,
        status: "COMPLETED",
        createdAt: dt,
        updatedAt: dt,
      });
    }
  }

  // 5. Dedicated Restricted Judge Demo Accounts (scoped TEAM_MEMBER, isolated to demo orgs)
  const judgeRestUser = await User.findOneAndUpdate(
    { username: "judge.restaurant" },
    {
      $setOnInsert: {
        name: "Hackathon Judge (Restaurant)",
        username: "judge.restaurant",
        email: "judge.restaurant@ozorko.demo",
        passwordHash: hash,
        role: "TEAM_MEMBER",
        organizationId: restaurantOrgId,
        branchIds: [restaurantMainBranchId, restaurantSecondBranchId],
        status: "ACTIVE",
        tokenVersion: 0,
      },
    },
    { upsert: true, new: true }
  );

  const judgeRestModules = [
    "pos_terminal",
    "shift_management",
    "order_desk",
    "order_drafts",
    "tables",
    "discounts",
    "digital_menu",
    "products",
    "product_categories",
    "product_units",
    "inventory_requests",
    "stock_movements",
    "vendors",
    "customers",
    "customer_credit",
    "installments",
    "employees",
    "attendance",
    "overtime_requests",
    "my_expenses",
    "expense_approvals",
    "expense_payments",
    "expense_categories",
    "transactions",
    "chart_of_accounts",
    "reports",
  ] as const;

  await UserModuleAccess.bulkWrite(
    judgeRestModules.map((moduleId) => ({
      updateOne: {
        filter: {
          organizationId: restaurantOrgId,
          userId: judgeRestUser._id,
          moduleId,
        },
        update: {
          $set: {
            canView: true,
            canCreate:
              moduleId === "pos_terminal" ||
              moduleId === "order_drafts" ||
              moduleId === "inventory_requests" ||
              moduleId === "my_expenses",
            canEdit: moduleId === "order_drafts",
            canDelete: false,
            canApprove: false,
          },
        },
        upsert: true,
      },
    }))
  );

  const judgeRetailUser = await User.findOneAndUpdate(
    { username: "judge.retail" },
    {
      $setOnInsert: {
        name: "Hackathon Judge (Retail)",
        username: "judge.retail",
        email: "judge.retail@metromart.demo",
        passwordHash: hash,
        role: "TEAM_MEMBER",
        organizationId: retailOrgId,
        branchIds: [retailBranchId],
        status: "ACTIVE",
        tokenVersion: 0,
      },
    },
    { upsert: true, new: true }
  );

  const judgeRetailModules = [
    "pos_terminal",
    "shift_management",
    "order_desk",
    "order_drafts",
    "discounts",
    "products",
    "product_categories",
    "product_units",
    "inventory_requests",
    "stock_movements",
    "vendors",
  ] as const;

  await UserModuleAccess.bulkWrite(
    judgeRetailModules.map((moduleId) => ({
      updateOne: {
        filter: {
          organizationId: retailOrgId,
          userId: judgeRetailUser._id,
          moduleId,
        },
        update: {
          $set: {
            canView: true,
            canCreate:
              moduleId === "pos_terminal" ||
              moduleId === "order_drafts" ||
              moduleId === "inventory_requests",
            canEdit: moduleId === "order_drafts",
            canDelete: false,
            canApprove: false,
          },
        },
        upsert: true,
      },
    }))
  );

  const stage4Audit = await AuditLog.countDocuments({
    action: "STAGE4_SEED_COMPLETED",
  });
  if (stage4Audit === 0) {
    await AuditLog.create({
      organizationId: restaurantOrgId,
      actorId: restaurantAdminId,
      actorName: restaurantAdminName,
      actorRole: "ADMIN",
      action: "STAGE4_SEED_COMPLETED",
      entityType: "Organization",
      entityId: orgIdStr,
      summary:
        "Completed Stage 04 Finance reconciliation, 30-day sales trend, and limited-module Retail team seed.",
    });
  }
}
