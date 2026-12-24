import { z } from "zod";
import { isValidLogoUrl } from "@/lib/storage";

export const customerInputSchema = z.object({
  customerCode: z
    .string()
    .trim()
    .min(2, "Customer ID is required")
    .max(40)
    .regex(/^[A-Za-z0-9._-]+$/, "Use letters, numbers, dots, underscores, or hyphens"),
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  email: z.string().trim().email("Valid email required").or(z.literal("")).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  identificationNumber: z.string().trim().max(60).optional().default(""),
  customerType: z
    .enum(["INDIVIDUAL", "BUSINESS", "WHOLESALE", "REGULAR"])
    .default("INDIVIDUAL"),
  creditLimit: z.coerce.number().min(0).default(0),
  openingBalance: z.coerce.number().min(0).optional().default(0),
  notes: z.string().trim().max(500).optional().default(""),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export const creditRepaymentSchema = z.object({
  customerId: z.string().min(1, "Customer is required"),
  branchId: z.string().optional(),
  amount: z.coerce.number().positive("Repayment amount must be greater than zero"),
  paymentMethod: z.enum(["CASH", "CARD", "OTHER"]).default("CASH"),
  idempotencyKey: z.string().trim().min(8).max(120),
  notes: z.string().trim().max(400).optional().default(""),
});

export const creditReversalSchema = z.object({
  entryId: z.string().min(1),
  reason: z.string().trim().min(3, "Reversal reason is required").max(300),
});

export const installmentPaymentSchema = z.object({
  amount: z.coerce.number().positive("Payment amount must be greater than zero"),
  paymentMethod: z.enum(["CASH", "CARD", "OTHER"]).default("CASH"),
  branchId: z.string().optional(),
  idempotencyKey: z.string().trim().min(8).max(120),
  notes: z.string().trim().max(400).optional().default(""),
});

export const employeeInputSchema = z.object({
  employeeCode: z
    .string()
    .trim()
    .min(2, "Employee ID is required")
    .max(40)
    .regex(/^[A-Za-z0-9._-]+$/, "Letters, numbers, dots, underscores, or hyphens only"),
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  profilePictureUrl: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidLogoUrl(v), "Invalid or oversized profile image"),
  fatherName: z.string().trim().max(120).optional().default(""),
  motherName: z.string().trim().max(120).optional().default(""),
  nationalId: z.string().trim().max(60).optional().default(""),
  gender: z.string().trim().max(30).optional().default(""),
  maritalStatus: z.string().trim().max(30).optional().default(""),
  dateOfBirth: z.string().nullable().optional().default(null),
  religion: z.string().trim().max(50).optional().default(""),
  nationality: z.string().trim().max(60).optional().default(""),
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  email: z.string().trim().email("Valid email required").or(z.literal("")).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  emergencyContactName: z.string().trim().max(100).optional().default(""),
  emergencyContactPhone: z.string().trim().max(30).optional().default(""),
  emergencyContactRelation: z.string().trim().max(50).optional().default(""),
  joiningDate: z.string().optional(),
  departmentId: z.string().nullable().optional().default(null),
  designation: z.string().trim().min(2, "Designation is required").max(100),
  branchId: z.string().min(1, "Branch is required"),
  employmentType: z
    .enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"])
    .default("FULL_TIME"),
  status: z
    .enum(["ACTIVE", "INACTIVE", "ON_LEAVE", "TERMINATED"])
    .default("ACTIVE"),
  basicSalary: z.coerce.number().min(0, "Basic salary cannot be negative").default(0),
  notes: z.string().trim().max(500).optional().default(""),
});

export const biometricEnrollSchema = z.object({
  consentGiven: z.literal(true, {
    errorMap: () => ({
      message: "Explicit employee consent is required before biometric enrollment.",
    }),
  }),
  vector: z
    .array(z.number().finite())
    .min(64, "Invalid face template")
    .max(512, "Invalid face template"),
});

export const attendancePunchSchema = z.object({
  employeeId: z.string().min(1, "Employee is required"),
  branchId: z.string().optional(),
  action: z.enum(["CHECK_IN", "CHECK_OUT", "MARK_STATUS"]),
  date: z.string().optional(),
  status: z
    .enum(["PRESENT", "ABSENT", "LATE", "ON_LEAVE", "HALF_DAY"])
    .optional(),
  notes: z.string().trim().max(300).optional().default(""),
});

export const kioskVerifySchema = z.object({
  employeeCode: z.string().trim().min(2, "Enter your Employee ID"),
  branchId: z.string().optional(),
  vector: z.array(z.number().finite()).min(64).max(512),
});

export const attendanceRequestCreateSchema = z.object({
  employeeId: z.string().optional(),
  requestType: z.enum([
    "ATTENDANCE_CORRECTION",
    "MISSING_CHECK_IN",
    "MISSING_CHECK_OUT",
    "LEAVE_REQUEST",
  ]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid YYYY-MM-DD date required"),
  requestedTime: z.string().trim().max(10).optional().default(""),
  reason: z.string().trim().min(3, "Reason is required").max(500),
  attachmentUrl: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidLogoUrl(v), "Invalid attachment"),
});

export const overtimeRequestCreateSchema = z.object({
  employeeId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid YYYY-MM-DD date required"),
  requestedHours: z.coerce.number().min(0.5).max(24),
  reason: z.string().trim().min(3, "Reason is required").max(500),
  attachmentUrl: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidLogoUrl(v), "Invalid attachment"),
});

export const requestReviewSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reviewRemarks: z.string().trim().max(400).optional().default(""),
  approvedHours: z.coerce.number().min(0.5).max(24).optional(),
});

export const salaryRecordUpsertSchema = z.object({
  employeeId: z.string().min(1, "Employee is required"),
  salaryPeriod: z.string().regex(/^\d{4}-\d{2}$/, "Salary period must be YYYY-MM"),
  basicSalary: z.coerce.number().min(0).optional(),
  allowances: z.coerce.number().min(0).default(0),
  overtimeAmount: z.coerce.number().min(0).default(0),
  deductions: z.coerce.number().min(0).default(0),
  notes: z.string().trim().max(400).optional().default(""),
});

export const salaryPaymentCreateSchema = z.object({
  amount: z.coerce.number().positive("Payment amount must be greater than zero"),
  paymentMethod: z
    .enum(["CASH", "CARD", "BANK_TRANSFER", "OTHER"])
    .default("CASH"),
  paymentReference: z.string().trim().max(80).optional().default(""),
  idempotencyKey: z.string().trim().min(8).max(120),
  notes: z.string().trim().max(400).optional().default(""),
});

export const expenseCategorySchema = z.object({
  name: z.string().trim().min(2, "Category name is required").max(80),
  description: z.string().trim().max(250).optional().default(""),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export const expenseCreateSchema = z.object({
  branchId: z.string().optional(),
  title: z.string().trim().min(2, "Expense title is required").max(140),
  categoryId: z.string().min(1, "Category is required"),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  expenseDate: z.string().optional(),
  description: z.string().trim().max(600).optional().default(""),
  receiptUrl: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidLogoUrl(v), "Invalid or oversized receipt image"),
});

export const expenseReviewSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  approvalRemarks: z.string().trim().max(400).optional().default(""),
});

export const expensePaymentCreateSchema = z.object({
  amount: z.coerce.number().positive("Payment amount must be greater than zero"),
  paymentMethod: z
    .enum(["CASH", "CARD", "BANK_TRANSFER", "OTHER"])
    .default("CASH"),
  paymentAccount: z.string().trim().max(80).optional().default("Petty Cash"),
  paymentReference: z.string().trim().max(80).optional().default(""),
  paidAt: z.string().optional(),
  idempotencyKey: z.string().trim().min(8).max(120),
  notes: z.string().trim().max(400).optional().default(""),
});
