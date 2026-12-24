import dotenv from "dotenv";
import path from "path";
import mongoose from "mongoose";
import {
  Account,
  Attendance,
  AttendanceRequest,
  AuditLog,
  BiometricEnrollment,
  Branch,
  BranchStock,
  BrandingSettings,
  Customer,
  CustomerCreditEntry,
  CustomerOrderRequest,
  Department,
  DigitalMenuSettings,
  Discount,
  Employee,
  EmployeeLeave,
  Expense,
  ExpenseCategory,
  ExpensePayment,
  FinancialEvent,
  InstallmentPayment,
  InstallmentPlan,
  InventoryRequest,
  JournalEntry,
  Order,
  OrderDraft,
  Organization,
  OrganizationModule,
  OvertimeRequest,
  Product,
  ProductCategory,
  ProductUnit,
  PurchaseReceipt,
  SalaryPayment,
  SalaryRecord,
  Shift,
  StockMovement,
  Table,
  User,
  UserModuleAccess,
  Vendor,
  VendorPayment,
} from "../src/models";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

const DEMO_SLUGS = ["ozorko-demo-restaurant", "metro-mart-express"];

/**
 * Safe, explicit demo reset script.
 * - Refuses to run when NODE_ENV === "production".
 * - Requires CONFIRM_DEMO_RESET=YES to prevent accidental execution.
 * - Deletes ONLY records belonging to the two demo organizations (`isDemo: true` & known demo slugs).
 * - NEVER drops the database or touches real organizations.
 */
async function resetDemoData() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to reset demo data in production.");
  }
  if (process.env.CONFIRM_DEMO_RESET !== "YES") {
    throw new Error(
      "Explicit confirmation required. Run with CONFIRM_DEMO_RESET=YES (PowerShell: `$env:CONFIRM_DEMO_RESET='YES'; npm run reset:demo`)."
    );
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set in .env.local.");
  }

  await mongoose.connect(uri);

  const demoOrgs = await Organization.find({
    slug: { $in: DEMO_SLUGS },
    isDemo: true,
  })
    .select("_id name slug")
    .lean();

  if (demoOrgs.length === 0) {
    console.log("No demo organizations found to reset. Run `npm run seed` to create them.");
    await mongoose.disconnect();
    return;
  }

  const orgIds = demoOrgs.map((o) => o._id);
  const filter = { organizationId: { $in: orgIds } };

  const modelsToClean: Array<{
    deleteMany: (query: Record<string, unknown>) => Promise<unknown>;
  }> = [
    Account,
    JournalEntry,
    FinancialEvent,
    VendorPayment,
    ExpensePayment,
    Expense,
    ExpenseCategory,
    SalaryPayment,
    SalaryRecord,
    OvertimeRequest,
    AttendanceRequest,
    EmployeeLeave,
    Attendance,
    BiometricEnrollment,
    Employee,
    InstallmentPayment,
    InstallmentPlan,
    CustomerCreditEntry,
    Customer,
    CustomerOrderRequest,
    DigitalMenuSettings,
    Order,
    OrderDraft,
    Table,
    Discount,
    Shift,
    PurchaseReceipt,
    Vendor,
    InventoryRequest,
    StockMovement,
    BranchStock,
    Product,
    ProductUnit,
    ProductCategory,
    UserModuleAccess,
    User,
    Department,
    Branch,
    BrandingSettings,
    OrganizationModule,
    AuditLog,
  ];

  for (const M of modelsToClean) {
    await M.deleteMany(filter);
  }
  await Organization.deleteMany({ _id: { $in: orgIds } });

  console.log(
    `Removed demo data for: ${demoOrgs.map((o) => o.name).join(", ")}. Run \`npm run seed\` to re-seed cleanly.`
  );
  await mongoose.disconnect();
}

resetDemoData().catch((err) => {
  console.error("Demo reset aborted:", err instanceof Error ? err.message : err);
  process.exit(1);
});
