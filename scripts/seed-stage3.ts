import mongoose from "mongoose";
import {
  Attendance,
  AttendanceRequest,
  AuditLog,
  Customer,
  CustomerCreditEntry,
  Department,
  Employee,
  Expense,
  ExpenseCategory,
  ExpensePayment,
  FinancialEvent,
  InstallmentPayment,
  InstallmentPlan,
  Order,
  OvertimeRequest,
  SalaryPayment,
  SalaryRecord,
  Shift,
} from "../src/models";
import { toMinor } from "../src/lib/money";
import { buildInstallmentSchedule } from "../src/services/customer.service";
import { ensureDefaultExpenseCategories } from "../src/services/expense.service";
import { formatOrgDateYYYYMMDD } from "../src/services/hr.service";

interface SeedStage3Params {
  restaurantOrgId: mongoose.Types.ObjectId;
  restaurantMainBranchId: mongoose.Types.ObjectId;
  restaurantSecondBranchId: mongoose.Types.ObjectId;
  restaurantAdminId: mongoose.Types.ObjectId;
  restaurantAdminName: string;
  restaurantTeamId: mongoose.Types.ObjectId;
  restaurantTeamName: string;
  retailOrgId: mongoose.Types.ObjectId;
  retailBranchId: mongoose.Types.ObjectId;
  retailAdminId: mongoose.Types.ObjectId;
  retailAdminName: string;
}

/**
 * Idempotent Stage 03 demo data seeder for Ozorko Demo Restaurant & Metro Mart Express.
 * Uses strictly fictional people/contacts and NEVER creates real biometric templates.
 */
export async function seedStage3DemoData(params: SeedStage3Params) {
  const {
    restaurantOrgId,
    restaurantMainBranchId,
    restaurantSecondBranchId,
    restaurantAdminId,
    restaurantAdminName,
    restaurantTeamId,
    restaurantTeamName,
  } = params;

  const todayStr = formatOrgDateYYYYMMDD(new Date(), "Asia/Karachi");
  const currentPeriod = todayStr.slice(0, 7);

  // =========================================================================
  // A. OZORKO DEMO RESTAURANT — 10 Fictional Customers, Credit & Installments
  // =========================================================================
  const restCustomersSeed = [
    { code: "CUST-1001", name: "Zainab Farooq", phone: "+92 300 0101001", email: "zainab.f@example.demo", type: "REGULAR" as const, limit: 50000, balance: 14500 },
    { code: "CUST-1002", name: "Hamza Siddiqui", phone: "+92 300 0101002", email: "hamza.s@example.demo", type: "BUSINESS" as const, limit: 100000, balance: 28000 },
    { code: "CUST-1003", name: "Sana Tariq", phone: "+92 300 0101003", email: "sana.t@example.demo", type: "INDIVIDUAL" as const, limit: 40000, balance: 0 },
    { code: "CUST-1004", name: "Kamran Qureshi", phone: "+92 300 0101004", email: "kamran.q@example.demo", type: "WHOLESALE" as const, limit: 150000, balance: 0 },
    { code: "CUST-1005", name: "Nadia Javed", phone: "+92 300 0101005", email: "nadia.j@example.demo", type: "REGULAR" as const, limit: 25000, balance: 0 },
    { code: "CUST-1006", name: "Faisal Mehmood", phone: "+92 300 0101006", email: "", type: "INDIVIDUAL" as const, limit: 20000, balance: 0 },
    { code: "CUST-1007", name: "Mariam Raza", phone: "+92 300 0101007", email: "", type: "REGULAR" as const, limit: 30000, balance: 0 },
    { code: "CUST-1008", name: "Adnan Malik", phone: "+92 300 0101008", email: "", type: "BUSINESS" as const, limit: 80000, balance: 0 },
    { code: "CUST-1009", name: "Hira Nawaz", phone: "+92 300 0101009", email: "", type: "INDIVIDUAL" as const, limit: 15000, balance: 0 },
    { code: "CUST-1010", name: "Tahir Mahmood", phone: "+92 300 0101010", email: "", type: "WHOLESALE" as const, limit: 120000, balance: 0 },
  ];

  const restCustMap = new Map<string, mongoose.Types.ObjectId>();
  for (const c of restCustomersSeed) {
    const doc = await Customer.findOneAndUpdate(
      { organizationId: restaurantOrgId, customerCode: c.code },
      {
        $setOnInsert: {
          organizationId: restaurantOrgId,
          customerCode: c.code,
          fullName: c.name,
          phone: c.phone,
          email: c.email,
          address: "Fictional Demo Block, Karachi",
          customerType: c.type,
          creditLimitMinor: toMinor(c.limit),
          openingBalanceMinor: 0,
          outstandingBalanceMinor: toMinor(c.balance),
          totalPurchasesMinor: toMinor(c.balance),
          totalPaidMinor: 0,
          status: "ACTIVE",
          createdBy: restaurantAdminId,
          createdByName: restaurantAdminName,
        },
      },
      { upsert: true, new: true }
    );
    restCustMap.set(c.code, doc._id);
  }

  // Link 3 demo customers to recent restaurant orders (purchase history)
  const sampleOrders = await Order.find({ organizationId: restaurantOrgId })
    .sort({ createdAt: -1 })
    .limit(3);
  const histCodes = ["CUST-1001", "CUST-1002", "CUST-1003"];
  for (let i = 0; i < sampleOrders.length && i < histCodes.length; i++) {
    const cid = restCustMap.get(histCodes[i]);
    const cname = restCustomersSeed[i].name;
    if (cid && !sampleOrders[i].customerId) {
      sampleOrders[i].customerId = cid;
      sampleOrders[i].customerName = cname;
      await sampleOrders[i].save();
    }
  }

  // Seed Credit Ledger Entries for the 2 customers with outstanding credit
  const restShift = await Shift.findOne({ organizationId: restaurantOrgId }).lean();
  const creditEntriesSeed = [
    {
      ref: "CRD-DEMO-0001",
      code: "CUST-1001",
      name: "Zainab Farooq",
      type: "CREDIT_SALE" as const,
      debit: 19500,
      credit: 0,
      prev: 0,
      next: 19500,
      due: new Date(Date.now() + 10 * 86400000),
      notes: "Corporate lunch catering order on credit",
    },
    {
      ref: "CRP-DEMO-0001",
      code: "CUST-1001",
      name: "Zainab Farooq",
      type: "REPAYMENT" as const,
      debit: 0,
      credit: 5000,
      prev: 19500,
      next: 14500,
      due: null,
      notes: "Partial cash repayment collected",
    },
    {
      ref: "CRD-DEMO-0002",
      code: "CUST-1002",
      name: "Hamza Siddiqui",
      type: "CREDIT_SALE" as const,
      debit: 28000,
      credit: 0,
      prev: 0,
      next: 28000,
      due: new Date(Date.now() - 3 * 86400000), // Overdue demo example
      notes: "Event catering platter order",
    },
  ];

  for (const ce of creditEntriesSeed) {
    const cid = restCustMap.get(ce.code);
    if (!cid) continue;
    await CustomerCreditEntry.findOneAndUpdate(
      { organizationId: restaurantOrgId, referenceNumber: ce.ref },
      {
        $setOnInsert: {
          organizationId: restaurantOrgId,
          branchId: restaurantMainBranchId,
          customerId: cid,
          customerName: ce.name,
          referenceNumber: ce.ref,
          transactionType: ce.type,
          debitMinor: toMinor(ce.debit),
          creditMinor: toMinor(ce.credit),
          previousBalanceMinor: toMinor(ce.prev),
          newBalanceMinor: toMinor(ce.next),
          dueDate: ce.due,
          paymentMethod: ce.type === "REPAYMENT" ? "CASH" : null,
          recordedBy: restaurantAdminId,
          recordedByName: restaurantAdminName,
          notes: ce.notes,
        },
      },
      { upsert: true }
    );
  }

  // Seed 1 Active Installment Plan + 1 Completed Installment Plan for Ozorko Demo Restaurant
  const cust3Id = restCustMap.get("CUST-1003");
  const cust4Id = restCustMap.get("CUST-1004");
  if (cust3Id && restShift) {
    const existingActivePlan = await InstallmentPlan.findOne({
      organizationId: restaurantOrgId,
      planNumber: "EMI-DEMO-0001",
    });
    if (!existingActivePlan) {
      const emiOrder = await Order.findOneAndUpdate(
        { organizationId: restaurantOrgId, orderNumber: "ORD-EMI-DEMO-1" },
        {
          $setOnInsert: {
            organizationId: restaurantOrgId,
            branchId: restaurantMainBranchId,
            shiftId: restShift._id,
            orderNumber: "ORD-EMI-DEMO-1",
            idempotencyKey: "seed-ord-emi-demo-1",
            orderType: "GENERAL_SALE",
            customerId: cust3Id,
            customerName: "Sana Tariq",
            cashierId: restaurantAdminId,
            cashierName: restaurantAdminName,
            items: [
              {
                productId: new mongoose.Types.ObjectId(),
                productName: "Catering Banquet Package (40 Guests)",
                sku: "BNQ-40",
                unitSymbol: "pkg",
                quantity: 1,
                unitPriceMinor: toMinor(60000),
                lineTotalMinor: toMinor(60000),
              },
            ],
            itemCount: 1,
            subtotalMinor: toMinor(60000),
            discountAmountMinor: 0,
            totalMinor: toMinor(60000),
            paymentMethod: "EMI",
            status: "COMPLETED",
          },
        },
        { upsert: true, new: true }
      );

      const firstDue = new Date();
      firstDue.setDate(firstDue.getDate() + 10);
      const schedule = buildInstallmentSchedule({
        remainingMinor: toMinor(48000),
        numberOfInstallments: 4,
        frequency: "MONTHLY",
        firstDueDate: firstDue,
      });
      // Mark installment #1 paid
      schedule[0].amountPaidMinor = schedule[0].amountDueMinor;
      schedule[0].remainingMinor = 0;
      schedule[0].status = "PAID";
      schedule[0].paymentDate = new Date();

      const plan = await InstallmentPlan.create({
        organizationId: restaurantOrgId,
        branchId: restaurantMainBranchId,
        planNumber: "EMI-DEMO-0001",
        customerId: cust3Id,
        customerName: "Sana Tariq",
        orderId: emiOrder._id,
        orderNumber: emiOrder.orderNumber,
        productSummary: "Catering Banquet Package (40 Guests)",
        totalSaleMinor: toMinor(60000),
        downPaymentMinor: toMinor(12000),
        remainingMinor: toMinor(48000),
        numberOfInstallments: 4,
        frequency: "MONTHLY",
        firstDueDate: firstDue,
        schedule,
        amountPaidMinor: toMinor(12000),
        outstandingMinor: toMinor(36000),
        status: "ACTIVE",
        createdBy: restaurantAdminId,
        createdByName: restaurantAdminName,
        notes: "Monthly installment arrangement (0% interest)",
      });

      await InstallmentPayment.findOneAndUpdate(
        { organizationId: restaurantOrgId, receiptNumber: "EMIP-DEMO-0001" },
        {
          $setOnInsert: {
            organizationId: restaurantOrgId,
            branchId: restaurantMainBranchId,
            installmentPlanId: plan._id,
            planNumber: plan.planNumber,
            customerId: cust3Id,
            customerName: "Sana Tariq",
            receiptNumber: "EMIP-DEMO-0001",
            idempotencyKey: "seed-emip-demo-0001",
            amountMinor: toMinor(12000),
            paymentMethod: "CASH",
            paidAt: new Date(),
            recordedBy: restaurantAdminId,
            recordedByName: restaurantAdminName,
            notes: "Installment #1 collected",
          },
        },
        { upsert: true }
      );
    }
  }

  if (cust4Id && restShift) {
    const existingDonePlan = await InstallmentPlan.findOne({
      organizationId: restaurantOrgId,
      planNumber: "EMI-DEMO-0002",
    });
    if (!existingDonePlan) {
      const doneOrder = await Order.findOneAndUpdate(
        { organizationId: restaurantOrgId, orderNumber: "ORD-EMI-DEMO-2" },
        {
          $setOnInsert: {
            organizationId: restaurantOrgId,
            branchId: restaurantMainBranchId,
            shiftId: restShift._id,
            orderNumber: "ORD-EMI-DEMO-2",
            idempotencyKey: "seed-ord-emi-demo-2",
            orderType: "GENERAL_SALE",
            customerId: cust4Id,
            customerName: "Kamran Qureshi",
            cashierId: restaurantAdminId,
            cashierName: restaurantAdminName,
            items: [
              {
                productId: new mongoose.Types.ObjectId(),
                productName: "Office Ramadan Iftar Box Contract",
                sku: "IFT-100",
                unitSymbol: "lot",
                quantity: 1,
                unitPriceMinor: toMinor(40000),
                lineTotalMinor: toMinor(40000),
              },
            ],
            itemCount: 1,
            subtotalMinor: toMinor(40000),
            discountAmountMinor: 0,
            totalMinor: toMinor(40000),
            paymentMethod: "EMI",
            status: "COMPLETED",
          },
        },
        { upsert: true, new: true }
      );

      const pastDue = new Date(Date.now() - 45 * 86400000);
      const schedule = buildInstallmentSchedule({
        remainingMinor: toMinor(30000),
        numberOfInstallments: 3,
        frequency: "MONTHLY",
        firstDueDate: pastDue,
      }).map((s) => ({
        ...s,
        amountPaidMinor: s.amountDueMinor,
        remainingMinor: 0,
        status: "PAID" as const,
        paymentDate: new Date(Date.now() - 5 * 86400000),
      }));

      await InstallmentPlan.create({
        organizationId: restaurantOrgId,
        branchId: restaurantMainBranchId,
        planNumber: "EMI-DEMO-0002",
        customerId: cust4Id,
        customerName: "Kamran Qureshi",
        orderId: doneOrder._id,
        orderNumber: doneOrder.orderNumber,
        productSummary: "Office Ramadan Iftar Box Contract",
        totalSaleMinor: toMinor(40000),
        downPaymentMinor: toMinor(10000),
        remainingMinor: toMinor(30000),
        numberOfInstallments: 3,
        frequency: "MONTHLY",
        firstDueDate: pastDue,
        schedule,
        amountPaidMinor: toMinor(30000),
        outstandingMinor: 0,
        status: "COMPLETED",
        createdBy: restaurantAdminId,
        createdByName: restaurantAdminName,
        notes: "Fully settled installment plan",
      });
    }
  }

  // =========================================================================
  // B. OZORKO DEMO RESTAURANT — 8 Fictional Employees, Attendance, Requests & Payroll
  // =========================================================================
  const depts = await Department.find({ organizationId: restaurantOrgId }).lean();
  const kitchenDept = depts[0]?._id ?? null;
  const frontDept = depts[1]?._id ?? kitchenDept;

  const employeesSeed = [
    { code: "EMP-001", name: restaurantTeamName, designation: "Lead Cashier", dept: frontDept, branch: restaurantMainBranchId, salary: 42000, linkUser: restaurantTeamId },
    { code: "EMP-002", name: "Danish Hussain", designation: "Head Chef", dept: kitchenDept, branch: restaurantMainBranchId, salary: 75000, linkUser: null },
    { code: "EMP-003", name: "Farhan Ali", designation: "Grill Cook", dept: kitchenDept, branch: restaurantMainBranchId, salary: 48000, linkUser: null },
    { code: "EMP-004", name: "Sadia Noor", designation: "Floor Supervisor", dept: frontDept, branch: restaurantMainBranchId, salary: 55000, linkUser: null },
    { code: "EMP-005", name: "Waqas Jamil", designation: "Inventory Clerk", dept: frontDept, branch: restaurantMainBranchId, salary: 40000, linkUser: null },
    { code: "EMP-006", name: "Rabia Iqbal", designation: "Branch Coordinator", dept: frontDept, branch: restaurantSecondBranchId, salary: 60000, linkUser: null },
    { code: "EMP-007", name: "Imran Shah", designation: "Pizza Station Chef", dept: kitchenDept, branch: restaurantSecondBranchId, salary: 52000, linkUser: null },
    { code: "EMP-008", name: "Salman Baig", designation: "Delivery Rider", dept: frontDept, branch: restaurantSecondBranchId, salary: 34000, linkUser: null },
  ];

  const empMap = new Map<string, mongoose.Types.ObjectId>();
  for (let i = 0; i < employeesSeed.length; i++) {
    const e = employeesSeed[i];
    const doc = await Employee.findOneAndUpdate(
      { organizationId: restaurantOrgId, employeeCode: e.code },
      {
        $setOnInsert: {
          organizationId: restaurantOrgId,
          branchId: e.branch,
          departmentId: e.dept,
          employeeCode: e.code,
          fullName: e.name,
          phone: `+92 311 020200${i + 1}`,
          email: `${e.code.toLowerCase()}@ozorko-demo.com`,
          address: "Demo Staff Colony, Karachi",
          designation: e.designation,
          employmentType: "FULL_TIME",
          status: "ACTIVE",
          basicSalaryMinor: toMinor(e.salary),
          joiningDate: new Date(Date.now() - (90 + i * 20) * 86400000),
          linkedUserId: e.linkUser,
          createdBy: restaurantAdminId,
        },
      },
      { upsert: true, new: true }
    );
    empMap.set(e.code, doc._id);
  }

  // Sample Today Attendance Records (Present, Late, Checked-In)
  const checkInMorning = new Date();
  checkInMorning.setHours(8, 55, 0, 0);
  const checkInLate = new Date();
  checkInLate.setHours(9, 28, 0, 0);

  for (const [code, status, cin] of [
    ["EMP-001", "PRESENT", checkInMorning],
    ["EMP-002", "PRESENT", checkInMorning],
    ["EMP-003", "LATE", checkInLate],
    ["EMP-004", "PRESENT", checkInMorning],
    ["EMP-006", "PRESENT", checkInMorning],
  ] as const) {
    const empId = empMap.get(code);
    const meta = employeesSeed.find((x) => x.code === code);
    if (!empId || !meta) continue;
    await Attendance.findOneAndUpdate(
      {
        organizationId: restaurantOrgId,
        employeeId: empId,
        attendanceDate: todayStr,
      },
      {
        $setOnInsert: {
          organizationId: restaurantOrgId,
          branchId: meta.branch,
          employeeId: empId,
          employeeName: meta.name,
          employeeCode: code,
          attendanceDate: todayStr,
          checkInAt: cin,
          checkOutAt: null,
          totalWorkingMinutes: 0,
          status,
          method: "MANUAL",
          recordedBy: restaurantAdminId,
          recordedByName: restaurantAdminName,
          notes: "Seeded demo daily attendance",
        },
      },
      { upsert: true }
    );
  }

  // 1 Pending Attendance Request + 1 Approved Overtime Request
  const emp1Id = empMap.get("EMP-001");
  const emp2Id = empMap.get("EMP-002");
  if (emp1Id) {
    await AttendanceRequest.findOneAndUpdate(
      { organizationId: restaurantOrgId, requestNumber: "ATR-DEMO-0001" },
      {
        $setOnInsert: {
          organizationId: restaurantOrgId,
          branchId: restaurantMainBranchId,
          employeeId: emp1Id,
          employeeName: restaurantTeamName,
          employeeCode: "EMP-001",
          requestNumber: "ATR-DEMO-0001",
          requestType: "MISSING_CHECK_OUT",
          date: formatOrgDateYYYYMMDD(new Date(Date.now() - 86400000), "Asia/Karachi"),
          requestedTime: "22:00",
          reason: "Forgot to punch out after closing dinner rush.",
          status: "PENDING",
          submittedBy: restaurantTeamId,
          submittedByName: restaurantTeamName,
        },
      },
      { upsert: true }
    );
  }

  if (emp2Id) {
    await OvertimeRequest.findOneAndUpdate(
      { organizationId: restaurantOrgId, requestNumber: "OTR-DEMO-0001" },
      {
        $setOnInsert: {
          organizationId: restaurantOrgId,
          branchId: restaurantMainBranchId,
          employeeId: emp2Id,
          employeeName: "Danish Hussain",
          employeeCode: "EMP-002",
          requestNumber: "OTR-DEMO-0001",
          date: formatOrgDateYYYYMMDD(new Date(Date.now() - 2 * 86400000), "Asia/Karachi"),
          requestedHours: 4,
          approvedHours: 4,
          reason: "Extended kitchen shift for corporate catering order.",
          status: "APPROVED",
          submittedBy: restaurantAdminId,
          submittedByName: restaurantAdminName,
          reviewedBy: restaurantAdminId,
          reviewedByName: restaurantAdminName,
          reviewRemarks: "Verified against catering dispatch sheet",
          reviewedAt: new Date(Date.now() - 86400000),
        },
      },
      { upsert: true }
    );
  }

  // Salary Records & Payments (1 Paid, 1 Partially Paid, 1 Pending)
  for (const sr of [
    { code: "EMP-001", allow: 3000, ot: 0, ded: 0, paid: 45000, status: "PAID" as const, rcpt: "SAL-DEMO-0001" },
    { code: "EMP-002", allow: 5000, ot: 4000, ded: 0, paid: 50000, status: "PARTIALLY_PAID" as const, rcpt: "SAL-DEMO-0002" },
    { code: "EMP-003", allow: 2000, ot: 0, ded: 1000, paid: 0, status: "PENDING" as const, rcpt: null },
  ]) {
    const empId = empMap.get(sr.code);
    const meta = employeesSeed.find((x) => x.code === sr.code);
    if (!empId || !meta) continue;
    const netMinor = toMinor(meta.salary + sr.allow + sr.ot - sr.ded);
    const paidMinor = toMinor(sr.paid);
    const rec = await SalaryRecord.findOneAndUpdate(
      { organizationId: restaurantOrgId, employeeId: empId, salaryPeriod: currentPeriod },
      {
        $setOnInsert: {
          organizationId: restaurantOrgId,
          branchId: meta.branch,
          employeeId: empId,
          employeeName: meta.name,
          employeeCode: sr.code,
          designation: meta.designation,
          salaryPeriod: currentPeriod,
          basicSalaryMinor: toMinor(meta.salary),
          allowancesMinor: toMinor(sr.allow),
          overtimeAmountMinor: toMinor(sr.ot),
          deductionsMinor: toMinor(sr.ded),
          netPayableMinor: netMinor,
          amountPaidMinor: paidMinor,
          remainingMinor: netMinor - paidMinor,
          status: sr.status,
          createdBy: restaurantAdminId,
        },
      },
      { upsert: true, new: true }
    );

    if (sr.rcpt && paidMinor > 0) {
      await SalaryPayment.findOneAndUpdate(
        { organizationId: restaurantOrgId, receiptNumber: sr.rcpt },
        {
          $setOnInsert: {
            organizationId: restaurantOrgId,
            branchId: meta.branch,
            salaryRecordId: rec._id,
            employeeId: empId,
            employeeName: meta.name,
            salaryPeriod: currentPeriod,
            receiptNumber: sr.rcpt,
            idempotencyKey: `seed-${sr.rcpt}`,
            amountMinor: paidMinor,
            paymentMethod: "BANK_TRANSFER",
            paymentReference: `TXN-${sr.code}`,
            paidAt: new Date(Date.now() - 2 * 86400000),
            recordedBy: restaurantAdminId,
            recordedByName: restaurantAdminName,
          },
        },
        { upsert: true }
      );
    }
  }

  // =========================================================================
  // C. OZORKO DEMO RESTAURANT — Expense Categories & 6 Expenses Across Statuses
  // =========================================================================
  await ensureDefaultExpenseCategories(restaurantOrgId.toString());
  const expCats = await ExpenseCategory.find({ organizationId: restaurantOrgId }).lean();
  const catByName = (n: string) =>
    expCats.find((c) => c.name === n) ?? expCats[0];

  const expensesSeed = [
    { num: "EXP-DEMO-0001", title: "Clifton Branch Monthly Rent", cat: "Rent", amount: 185000, app: "APPROVED" as const, pay: "PAID" as const, paid: 185000, daysAgo: 8 },
    { num: "EXP-DEMO-0002", title: "Commercial Electricity & Gas Bill", cat: "Utilities", amount: 64500, app: "APPROVED" as const, pay: "PAID" as const, paid: 64500, daysAgo: 5 },
    { num: "EXP-DEMO-0003", title: "Deep Fryer Thermostat Repair", cat: "Maintenance", amount: 14200, app: "APPROVED" as const, pay: "UNPAID" as const, paid: 0, daysAgo: 3 },
    { num: "EXP-DEMO-0004", title: "Rider Fuel Reimbursement", cat: "Transportation", amount: 8500, app: "PENDING" as const, pay: "UNPAID" as const, paid: 0, daysAgo: 1 },
    { num: "EXP-DEMO-0005", title: "Weekend Social Media Boost", cat: "Marketing", amount: 12000, app: "PENDING" as const, pay: "UNPAID" as const, paid: 0, daysAgo: 0 },
    { num: "EXP-DEMO-0006", title: "Unapproved Decorative Lighting", cat: "Miscellaneous", amount: 9500, app: "REJECTED" as const, pay: "UNPAID" as const, paid: 0, daysAgo: 4 },
  ];

  for (const ex of expensesSeed) {
    const c = catByName(ex.cat);
    if (!c) continue;
    const amtMinor = toMinor(ex.amount);
    const paidMinor = toMinor(ex.paid);
    const expDoc = await Expense.findOneAndUpdate(
      { organizationId: restaurantOrgId, expenseNumber: ex.num },
      {
        $setOnInsert: {
          organizationId: restaurantOrgId,
          branchId: restaurantMainBranchId,
          categoryId: c._id,
          categoryName: c.name,
          expenseNumber: ex.num,
          title: ex.title,
          description: `Demo operational expense: ${ex.title}`,
          amountMinor: amtMinor,
          paidAmountMinor: paidMinor,
          remainingAmountMinor: amtMinor - paidMinor,
          expenseDate: new Date(Date.now() - ex.daysAgo * 86400000),
          submittedBy: restaurantTeamId,
          submittedByName: restaurantTeamName,
          approvalStatus: ex.app,
          approvedBy: ex.app !== "PENDING" ? restaurantAdminId : null,
          approvedByName: ex.app !== "PENDING" ? restaurantAdminName : "",
          approvedAt: ex.app !== "PENDING" ? new Date(Date.now() - ex.daysAgo * 86400000) : null,
          approvalRemarks: ex.app === "REJECTED" ? "Deferred to next quarter budget" : "",
          paymentStatus: ex.pay,
        },
      },
      { upsert: true, new: true }
    );

    if (paidMinor > 0) {
      const pRcpt = `EXPP-${ex.num.slice(-4)}`;
      await ExpensePayment.findOneAndUpdate(
        { organizationId: restaurantOrgId, receiptNumber: pRcpt },
        {
          $setOnInsert: {
            organizationId: restaurantOrgId,
            branchId: restaurantMainBranchId,
            expenseId: expDoc._id,
            expenseNumber: ex.num,
            expenseTitle: ex.title,
            receiptNumber: pRcpt,
            idempotencyKey: `seed-${pRcpt}`,
            amountMinor: paidMinor,
            paymentMethod: "BANK_TRANSFER",
            paymentAccount: "Operating Bank Account",
            paidAt: new Date(Date.now() - ex.daysAgo * 86400000),
            recordedBy: restaurantAdminId,
            recordedByName: restaurantAdminName,
          },
        },
        { upsert: true }
      );
    }
  }

  // Sample Deduplicated Financial Events (Accruals + Settlements balanced 1:1 for Stage 04 Finance)
  const finEventsSeed = [
    { ref: "SEED_CREDIT_SALE_1", type: "CREDIT_SALE" as const, mod: "customer_credit", dir: "NON_CASH" as const, amt: 19500, method: "CREDIT", acct: "Accounts Receivable / Sales" },
    { ref: "SEED_CREDIT_REPAY_1", type: "CREDIT_REPAYMENT" as const, mod: "customer_credit", dir: "INFLOW" as const, amt: 5000, method: "CASH", acct: "Accounts Receivable" },
    { ref: "SEED_CREDIT_SALE_2", type: "CREDIT_SALE" as const, mod: "customer_credit", dir: "NON_CASH" as const, amt: 28000, method: "CREDIT", acct: "Accounts Receivable / Sales" },
    { ref: "SEED_EMI_SALE_1", type: "EMI_SALE" as const, mod: "installments", dir: "NON_CASH" as const, amt: 60000, method: "EMI", acct: "Installment Receivable / Sales" },
    { ref: "SEED_EMI_DOWN_1", type: "EMI_DOWN_PAYMENT" as const, mod: "installments", dir: "INFLOW" as const, amt: 12000, method: "CASH", acct: "Installment Down Payment" },
    { ref: "SEED_EMI_COLLECT_1", type: "INSTALLMENT_REPAYMENT" as const, mod: "installments", dir: "INFLOW" as const, amt: 12000, method: "CASH", acct: "Installment Receivables" },
    { ref: "SEED_SAL_ACCRUAL_1", type: "SALARY_ACCRUAL" as const, mod: "salary_payments", dir: "NON_CASH" as const, amt: 178000, method: null, acct: "Salaries Expense / Salaries Payable" },
    { ref: "SEED_SAL_PAY_1", type: "SALARY_PAYMENT" as const, mod: "salary_payments", dir: "OUTFLOW" as const, amt: 95000, method: "BANK_TRANSFER", acct: "Payroll Expense" },
    { ref: "SEED_EXP_APP_1", type: "EXPENSE_APPROVAL" as const, mod: "expense_approvals", dir: "NON_CASH" as const, amt: 185000, method: null, acct: "Rent" },
    { ref: "SEED_EXP_PAY_1", type: "EXPENSE_PAYMENT" as const, mod: "expense_payments", dir: "OUTFLOW" as const, amt: 185000, method: "BANK_TRANSFER", acct: "Rent" },
    { ref: "SEED_EXP_APP_2", type: "EXPENSE_APPROVAL" as const, mod: "expense_approvals", dir: "NON_CASH" as const, amt: 64500, method: null, acct: "Utilities" },
    { ref: "SEED_EXP_PAY_2", type: "EXPENSE_PAYMENT" as const, mod: "expense_payments", dir: "OUTFLOW" as const, amt: 64500, method: "BANK_TRANSFER", acct: "Utilities" },
    { ref: "SEED_EXP_APP_3", type: "EXPENSE_APPROVAL" as const, mod: "expense_approvals", dir: "NON_CASH" as const, amt: 14200, method: null, acct: "Maintenance" },
  ];
  for (const fe of finEventsSeed) {
    await FinancialEvent.findOneAndUpdate(
      { organizationId: restaurantOrgId, eventRef: fe.ref },
      {
        $setOnInsert: {
          organizationId: restaurantOrgId,
          branchId: restaurantMainBranchId,
          eventRef: fe.ref,
          eventType: fe.type,
          sourceModule: fe.mod,
          sourceRecordId: fe.ref,
          sourceReference: fe.ref,
          cashFlowDirection: fe.dir,
          amountMinor: toMinor(fe.amt),
          currency: "PKR",
          paymentMethod: fe.method,
          accountHint: fe.acct,
          recordedBy: restaurantAdminId,
          recordedByName: restaurantAdminName,
          journalPosted: false,
          journalEntryId: null,
          occurredAt: new Date(),
        },
      },
      { upsert: true }
    );
  }

  // Note: Organization B (Metro Mart Express) intentionally enables ONLY POS & Inventory
  // to demonstrate strict modular SaaS isolation — no Customer/HR/Expense data is seeded there.

  const existingStage3Audit = await AuditLog.countDocuments({
    action: "STAGE3_SEED_COMPLETED",
  });
  if (existingStage3Audit === 0) {
    await AuditLog.create({
      organizationId: restaurantOrgId,
      actorId: restaurantAdminId,
      actorName: restaurantAdminName,
      actorRole: "ADMIN",
      action: "STAGE3_SEED_COMPLETED",
      entityType: "Organization",
      entityId: restaurantOrgId.toString(),
      summary:
        "Seeded Stage 03 Customer, Credit, Installment, HR, Attendance, Payroll, Expense, and FinancialEvent demo data.",
    });
  }
}
