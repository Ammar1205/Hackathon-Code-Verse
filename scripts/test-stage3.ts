import assert from "node:assert/strict";
import {
  calculateDiscountMinor,
  fromMinor,
  toMinor,
} from "../src/lib/money";
import {
  cosineSimilarity,
  decryptBiometricVector,
  encryptBiometricVector,
} from "../src/lib/biometric-crypto";
import {
  buildInstallmentSchedule,
  computeEffectivePlanStatus,
} from "../src/services/customer.service";
import {
  biometricEnrollSchema,
  creditRepaymentSchema,
  expenseCreateSchema,
  salaryRecordUpsertSchema,
} from "../src/lib/validators-stage3";

process.env.AUTH_SECRET =
  process.env.AUTH_SECRET || "unit-test-secret-key-with-at-least-32-chars";
process.env.BIOMETRIC_ENCRYPTION_KEY =
  process.env.BIOMETRIC_ENCRYPTION_KEY || "unit-test-biometric-key-at-least-32-chars";
process.env.MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/ozorko-unit-test";

let passed = 0;

function runTest(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

console.log("Running Ozorko Stage 03 automated unit tests...\n");

runTest("Money helpers convert accurately to/from integer minor units", () => {
  assert.equal(toMinor(60000), 6000000);
  assert.equal(toMinor(19.99), 1999);
  assert.equal(fromMinor(1999), 19.99);
  assert.equal(calculateDiscountMinor(10000, "PERCENTAGE", 10), 1000);
  assert.equal(calculateDiscountMinor(10000, "FIXED", 500), 10000); // capped at subtotal
});

runTest("Installment schedule sum ALWAYS equals remaining financed balance (exact rounding)", () => {
  for (const [financed, count] of [
    [4800000, 6],
    [1000000, 3], // 3333.33 + 3333.33 + 3333.34
    [500005, 7],
    [1234567, 12],
  ]) {
    const sched = buildInstallmentSchedule({
      remainingMinor: financed,
      numberOfInstallments: count,
      frequency: "MONTHLY",
      firstDueDate: new Date("2026-06-01T00:00:00Z"),
    });
    assert.equal(sched.length, count);
    const totalScheduled = sched.reduce((s, item) => s + item.amountDueMinor, 0);
    assert.equal(totalScheduled, financed);
    assert.ok(sched.every((item) => item.remainingMinor === item.amountDueMinor));
  }
});

runTest("Effective installment plan status detects COMPLETED, OVERDUE, and ACTIVE accurately", () => {
  assert.equal(
    computeEffectivePlanStatus({
      status: "ACTIVE",
      outstandingMinor: 0,
      schedule: [],
    }),
    "COMPLETED"
  );
  const pastDue = [
    {
      installmentNumber: 1,
      dueDate: new Date(Date.now() - 3 * 86400000),
      amountDueMinor: 50000,
      amountPaidMinor: 0,
      remainingMinor: 50000,
      status: "PENDING" as const,
      paymentDate: null,
    },
  ];
  assert.equal(
    computeEffectivePlanStatus({
      status: "ACTIVE",
      outstandingMinor: 50000,
      schedule: pastDue,
    }),
    "OVERDUE"
  );

  const futureDue = [
    {
      installmentNumber: 1,
      dueDate: new Date(Date.now() + 10 * 86400000),
      amountDueMinor: 50000,
      amountPaidMinor: 0,
      remainingMinor: 50000,
      status: "PENDING" as const,
      paymentDate: null,
    },
  ];
  assert.equal(
    computeEffectivePlanStatus({
      status: "ACTIVE",
      outstandingMinor: 50000,
      schedule: futureDue,
    }),
    "ACTIVE"
  );
});

runTest("Biometric AES-256-GCM encryption roundtrip, tamper detection & cosine similarity", () => {
  const vec = Array.from({ length: 128 }, (_, i) => Number((Math.sin(i) * 0.5).toFixed(4)));
  const encrypted = encryptBiometricVector(vec);
  assert.ok(encrypted.ciphertext.length > 0);
  assert.ok(encrypted.iv.length > 0);
  assert.ok(encrypted.authTag.length > 0);

  const decrypted = decryptBiometricVector(encrypted);
  assert.equal(decrypted.length, 128);
  assert.ok(cosineSimilarity(vec, decrypted) > 0.9999);

  const inverted = vec.map((v) => -v);
  assert.ok(cosineSimilarity(vec, inverted) < 0);

  // Tampered auth tag must throw
  assert.throws(() =>
    decryptBiometricVector({
      ...encrypted,
      authTag: Buffer.alloc(16, 1).toString("base64"),
    })
  );
});

runTest("Stage 03 Zod validators enforce consent, positive amounts, and salary period format", () => {
  const noConsent = biometricEnrollSchema.safeParse({
    consentGiven: false,
    vector: Array.from({ length: 128 }, () => 0.1),
  });
  assert.equal(noConsent.success, false);

  const negRepay = creditRepaymentSchema.safeParse({
    customerId: "123",
    amount: -50,
    idempotencyKey: "key-12345678",
  });
  assert.equal(negRepay.success, false);

  const badPeriod = salaryRecordUpsertSchema.safeParse({
    employeeId: "123",
    salaryPeriod: "2026/05",
    allowances: 0,
    overtimeAmount: 0,
    deductions: 0,
  });
  assert.equal(badPeriod.success, false);

  const okExpense = expenseCreateSchema.safeParse({
    title: "Utility Bill",
    categoryId: "cat1",
    amount: 4500,
  });
  assert.equal(okExpense.success, true);
});

console.log(`\nAll ${passed} Stage 03 unit tests passed.`);
