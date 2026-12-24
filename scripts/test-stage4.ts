import assert from "node:assert/strict";
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  buildStatementsFromAccountTotals,
  mapFinancialEventToAccountLines,
  validateBalancedJournalLines,
  type AccountBalanceRow,
} from "../src/services/finance.service";
import {
  computeSafeDeltaPercent,
  resolveReportDateRange,
} from "../src/services/reports.service";
import { MODULE_PRESETS } from "../src/config/modules";
import {
  accountInputSchema,
  manualJournalSchema,
  orderRefundSchema,
  vendorPaymentSchema,
} from "../src/lib/validators-stage4";
import { NORMAL_BALANCE_BY_CATEGORY } from "../src/types";

let passed = 0;

function runTest(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

console.log("Running Ozorko Stage 04 Finance, Accounting, Reports & Isolation tests...\n");

runTest("Double-entry validator enforces balanced integer minor-unit lines", () => {
  const valid = validateBalancedJournalLines([
    { accountId: "a1", debitMinor: 500000, creditMinor: 0 },
    { accountId: "a2", debitMinor: 0, creditMinor: 500000 },
  ]);
  assert.equal(valid.totalDebitMinor, 500000);
  assert.equal(valid.totalCreditMinor, 500000);

  // Reject unbalanced
  assert.throws(() =>
    validateBalancedJournalLines([
      { accountId: "a1", debitMinor: 500000, creditMinor: 0 },
      { accountId: "a2", debitMinor: 0, creditMinor: 499900 },
    ])
  );

  // Reject single line
  assert.throws(() =>
    validateBalancedJournalLines([
      { accountId: "a1", debitMinor: 500000, creditMinor: 0 },
    ])
  );

  // Reject line with both debit & credit non-zero
  assert.throws(() =>
    validateBalancedJournalLines([
      { accountId: "a1", debitMinor: 5000, creditMinor: 5000 },
      { accountId: "a2", debitMinor: 0, creditMinor: 0 },
    ])
  );
});

runTest("Financial event mapper produces balanced entries & never double-counts revenue or expenses", () => {
  const events = [
    { eventType: "CASH_SALE" as const, amountMinor: 500000, paymentMethod: "CASH" },
    { eventType: "COGS_RECORDED" as const, amountMinor: 300000 },
    { eventType: "CARD_SALE" as const, amountMinor: 400000, paymentMethod: "CARD" },
    { eventType: "CREDIT_SALE" as const, amountMinor: 1000000, paymentMethod: "CREDIT" },
    { eventType: "CREDIT_REPAYMENT" as const, amountMinor: 300000, paymentMethod: "CASH" },
    { eventType: "EMI_SALE" as const, amountMinor: 6000000, paymentMethod: "EMI" },
    { eventType: "EMI_DOWN_PAYMENT" as const, amountMinor: 1200000, paymentMethod: "CASH" },
    { eventType: "INSTALLMENT_REPAYMENT" as const, amountMinor: 800000, paymentMethod: "BANK_TRANSFER" },
    { eventType: "VENDOR_PURCHASE" as const, amountMinor: 2000000 },
    { eventType: "VENDOR_PAYMENT" as const, amountMinor: 1500000, paymentMethod: "BANK_TRANSFER" },
    { eventType: "EXPENSE_APPROVAL" as const, amountMinor: 500000, accountHint: "Rent" },
    { eventType: "EXPENSE_PAYMENT" as const, amountMinor: 500000, paymentMethod: "BANK_TRANSFER" },
    { eventType: "SALARY_ACCRUAL" as const, amountMinor: 1000000 },
    { eventType: "SALARY_PAYMENT" as const, amountMinor: 1000000, paymentMethod: "BANK_TRANSFER" },
    { eventType: "SALE_REFUND" as const, amountMinor: 100000, paymentMethod: "CASH" },
    { eventType: "COGS_REVERSAL" as const, amountMinor: 60000 },
  ];

  // Accumulate into a simulated ledger across the 19 default accounts
  const totals = new Map<string, { debit: number; credit: number }>();
  const post = (code: string, d: number, c: number) => {
    const cur = totals.get(code) ?? { debit: 0, credit: 0 };
    cur.debit += d;
    cur.credit += c;
    totals.set(code, cur);
  };

  // Opening capital: Dr Cash 10,000, Dr Bank 50,000, Dr Inventory 20,000 / Cr Owner Capital 80,000
  post("1010", 1000000, 0);
  post("1020", 5000000, 0);
  post("1200", 2000000, 0);
  post("3010", 0, 8000000);

  for (const ev of events) {
    const lines = mapFinancialEventToAccountLines(ev);
    assert.ok(lines && lines.length === 2);
    const dSum = lines.reduce((s, l) => s + l.debitMinor, 0);
    const cSum = lines.reduce((s, l) => s + l.creditMinor, 0);
    assert.equal(dSum, cSum, `Event ${ev.eventType} must be balanced`);
    for (const l of lines) post(l.accountCode, l.debitMinor, l.creditMinor);
  }

  const rows: AccountBalanceRow[] = DEFAULT_CHART_OF_ACCOUNTS.map((spec) => {
    const t = totals.get(spec.code) ?? { debit: 0, credit: 0 };
    const normal = NORMAL_BALANCE_BY_CATEGORY[spec.category];
    const bal = normal === "DEBIT" ? t.debit - t.credit : t.credit - t.debit;
    return {
      accountId: spec.code,
      code: spec.code,
      name: spec.name,
      category: spec.category,
      subType: spec.subType,
      normalBalance: normal,
      debitMinor: t.debit,
      creditMinor: t.credit,
      balanceMinor: bal,
    };
  });

  const st = buildStatementsFromAccountTotals(rows);

  // 1. Trial balance MUST balance
  assert.equal(st.trialBalance.isBalanced, true);
  assert.equal(st.trialBalance.totalDebitMinor, st.trialBalance.totalCreditMinor);

  // 2. Balance Sheet MUST balance: Assets === Liabilities + Equity (with Net Profit)
  assert.equal(st.balanceSheet.isBalanced, true);
  assert.equal(
    st.balanceSheet.totalAssetsMinor,
    st.balanceSheet.totalLiabilitiesAndEquityMinor
  );

  // 3. Revenue = Cash (5k) + Card (4k) + Credit (10k) + EMI (60k) - Refund (1k) = 78,000 PKR (7,800,000 minor)
  //    Repayments & down payments are NOT counted as revenue!
  assert.equal(st.profitAndLoss.totalRevenueMinor, 7800000);

  // 4. Expenses = COGS (3k - 0.6k = 2.4k) + Rent (5k, NOT 10k!) + Salaries (10k, NOT 20k!) = 17,400 PKR (1,740,000 minor)
  //    Vendor inventory purchase (20k) is Inventory Asset, NOT operating expense!
  assert.equal(st.profitAndLoss.totalExpensesMinor, 1740000);
  assert.equal(st.profitAndLoss.netProfitMinor, 7800000 - 1740000);

  // 5. Receivables (AR) = Credit (10k - 3k = 7k) + EMI (60k - 12k down - 8k inst = 40k) = 47,000 PKR (4,700,000 minor)
  assert.equal(st.kpis.accountsReceivableMinor, 4700000);

  // 6. Payables (AP) = Vendor (20k - 15k = 5k) + Expense (5k - 5k = 0) = 5,000 PKR (500,000 minor)
  assert.equal(st.kpis.accountsPayableMinor, 500000);
  assert.equal(st.kpis.salariesPayableMinor, 0);
});

runTest("Module presets enforce strict limited-module Retail isolation", () => {
  const retail = MODULE_PRESETS.pos_inventory.modules;
  assert.ok(retail.includes("pos_terminal"));
  assert.ok(retail.includes("products"));
  assert.ok(!retail.includes("transactions"));
  assert.ok(!retail.includes("chart_of_accounts"));
  assert.ok(!retail.includes("reports"));
  assert.ok(!retail.includes("employees"));
  assert.ok(!retail.includes("tables"));
  assert.ok(!retail.includes("digital_menu"));

  const restaurant = MODULE_PRESETS.restaurant.modules;
  assert.ok(restaurant.includes("transactions"));
  assert.ok(restaurant.includes("chart_of_accounts"));
  assert.ok(restaurant.includes("reports"));
  assert.ok(restaurant.includes("tables"));
});

runTest("Report date presets and safe period-over-period delta never produce Infinity", () => {
  assert.equal(computeSafeDeltaPercent(10000, 0), null);
  assert.equal(computeSafeDeltaPercent(0, 0), null);
  assert.equal(computeSafeDeltaPercent(12000, 10000), 20);
  assert.equal(computeSafeDeltaPercent(8000, 10000), -20);

  const range = resolveReportDateRange("LAST_30_DAYS");
  assert.ok(range.end.getTime() > range.start.getTime());
  assert.ok(range.prevEnd.getTime() < range.start.getTime());
});

runTest("Stage 04 Zod validators enforce strict account, journal, refund & vendor payment rules", () => {
  assert.equal(
    accountInputSchema.safeParse({ code: "5450", name: "Packaging", category: "EXPENSE" }).success,
    true
  );
  assert.equal(
    accountInputSchema.safeParse({ code: "bad code!", name: "X", category: "EXPENSE" }).success,
    false
  );
  assert.equal(
    manualJournalSchema.safeParse({
      description: "Test",
      idempotencyKey: "jrn-12345678",
      lines: [{ accountId: "a1", debit: 100, credit: 0 }], // < 2 lines
    }).success,
    false
  );
  assert.equal(
    orderRefundSchema.safeParse({
      reason: "Customer returned damaged item",
      refundMethod: "CASH",
      restockItems: true,
      idempotencyKey: "ref-12345678",
    }).success,
    true
  );
  assert.equal(
    vendorPaymentSchema.safeParse({
      amount: -500,
      idempotencyKey: "vnd-12345678",
    }).success,
    false
  );
});

console.log(`\nAll ${passed} Stage 04 unit & accounting integrity tests passed.`);
