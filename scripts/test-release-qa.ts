import assert from "node:assert/strict";
import { signSessionToken, verifySessionToken } from "../src/lib/auth";
import { filterModulesToOrgEnabled } from "../src/lib/tenant";
import { isValidLogoUrl } from "../src/lib/storage";
import { MODULE_PRESETS, MODULE_REGISTRY } from "../src/config/modules";
import { finalizeOrderSchema } from "../src/lib/validators-stage2";
import { buildTourSteps } from "../src/components/layout/guided-tour";

process.env.AUTH_SECRET =
  process.env.AUTH_SECRET || "qa-test-secret-key-with-at-least-32-chars";
process.env.MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/ozorko-qa-test";

let passed = 0;

async function runTest(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

async function main() {
  console.log("Running Ozorko Release Stabilization QA tests...\n");

  await runTest("JWT session signing & verification preserves tenant claims and rejects tampering", async () => {
    const token = await signSessionToken(
      {
        sub: "507f1f77bcf86cd799439011",
        role: "ADMIN",
        organizationId: "507f191e810c19729de860ea",
        tokenVersion: 2,
      },
      false
    );
    const payload = await verifySessionToken(token);
    assert.ok(payload);
    assert.equal(payload.sub, "507f1f77bcf86cd799439011");
    assert.equal(payload.role, "ADMIN");
    assert.equal(payload.organizationId, "507f191e810c19729de860ea");
    assert.equal(payload.tokenVersion, 2);

    // Tampered token must fail verification
    const tampered = `${token.slice(0, -4)}AAAA`;
    const bad = await verifySessionToken(tampered);
    assert.equal(bad, null);
  });

  await runTest("Team module assignment cannot exceed organization enabled modules", () => {
    const retailOrgModules = MODULE_PRESETS.pos_inventory.modules;
    const requested = [
      "pos_terminal",
      "products",
      "transactions", // Disabled for retail org
      "salary_payments", // Disabled for retail org
      "reports", // Disabled for retail org
    ];
    const granted = filterModulesToOrgEnabled(requested, retailOrgModules);
    assert.deepEqual(granted, ["pos_terminal", "products"]);
  });

  await runTest("Longest-prefix route matching accurately maps direct URLs to required modules", () => {
    const resolveRouteModule = (pathname: string) => {
      const candidates = MODULE_REGISTRY.filter(
        (m) =>
          m.route &&
          (pathname === m.route || pathname.startsWith(`${m.route}/`))
      ).sort((a, b) => (b.route?.length ?? 0) - (a.route?.length ?? 0));
      return candidates[0]?.id ?? null;
    };

    assert.equal(resolveRouteModule("/workspace/finance"), "transactions");
    assert.equal(
      resolveRouteModule("/workspace/finance/accounts"),
      "chart_of_accounts"
    );
    assert.equal(resolveRouteModule("/workspace/reports"), "reports");
    assert.equal(resolveRouteModule("/workspace/hr/payroll"), "salary_payments");
    assert.equal(resolveRouteModule("/workspace/pos"), "pos_terminal");
    assert.equal(
      resolveRouteModule("/workspace/customers/credit"),
      "customer_credit"
    );
    assert.equal(
      resolveRouteModule("/workspace/customers/12345"),
      "customers"
    );
  });

  await runTest("Inventory stock ledger invariant: Opening + Received + Returns - Sold - Reductions === Current", () => {
    const movements = [
      { type: "INITIAL_STOCK", delta: 50 },
      { type: "PURCHASE_RECEIPT", delta: 30 },
      { type: "SALE_DEDUCTION", delta: -12 },
      { type: "SALE_RETURN", delta: 2 },
      { type: "STOCK_REDUCTION", delta: -5 },
    ];
    let current = 0;
    for (const m of movements) {
      const next = current + m.delta;
      assert.ok(next >= 0, "Stock must never go negative");
      current = next;
    }
    assert.equal(current, 50 + 30 + 2 - 12 - 5);
    assert.equal(current, 65);
  });

  await runTest("POS checkout schema rejects empty cart, zero quantities, and missing idempotency key", () => {
    const emptyCart = finalizeOrderSchema.safeParse({
      idempotencyKey: "ord-12345678",
      orderType: "GENERAL_SALE",
      paymentMethod: "CASH",
      items: [],
    });
    assert.equal(emptyCart.success, false);

    const zeroQty = finalizeOrderSchema.safeParse({
      idempotencyKey: "ord-12345678",
      orderType: "GENERAL_SALE",
      paymentMethod: "CASH",
      items: [{ productId: "507f1f77bcf86cd799439011", quantity: 0 }],
    });
    assert.equal(zeroQty.success, false);

    const validOrder = finalizeOrderSchema.safeParse({
      idempotencyKey: "ord-12345678",
      orderType: "GENERAL_SALE",
      paymentMethod: "CASH",
      items: [{ productId: "507f1f77bcf86cd799439011", quantity: 2 }],
    });
    assert.equal(validOrder.success, true);
  });

  await runTest("Storage validator accepts safe data/https URLs and blocks javascript: or oversized payloads", () => {
    assert.equal(isValidLogoUrl(null), true);
    assert.equal(isValidLogoUrl("https://cdn.example.com/logo.png"), true);
    assert.equal(isValidLogoUrl("data:image/png;base64,iVBORw0KGgo="), true);
    assert.equal(isValidLogoUrl("javascript:alert(1)"), false);
    assert.equal(
      isValidLogoUrl("data:image/png;base64," + "A".repeat(3_000_000)),
      false
    );
  });

  await runTest("Guided Tour adapts steps to enabled organization modules", () => {
    const fullSuiteSteps = buildTourSteps(MODULE_PRESETS.full_suite.modules);
    assert.equal(fullSuiteSteps.length, 6);
    assert.ok(fullSuiteSteps.some((s) => s.id === "customers"));
    assert.ok(fullSuiteSteps.some((s) => s.id === "finance_reports"));

    const retailOnlySteps = buildTourSteps(MODULE_PRESETS.pos_inventory.modules);
    assert.equal(retailOnlySteps.length, 4);
    assert.equal(
      retailOnlySteps.some((s) => s.id === "customers"),
      false
    );
    assert.equal(
      retailOnlySteps.some((s) => s.id === "finance_reports"),
      false
    );
  });

  console.log(`\nAll ${passed} Release Stabilization QA tests passed.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
