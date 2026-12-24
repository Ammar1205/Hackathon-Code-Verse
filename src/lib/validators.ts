import { z } from "zod";
import { ALL_MODULE_IDS } from "@/config/modules";
import { isValidLogoUrl } from "@/lib/storage";

const moduleIdEnum = z.enum(ALL_MODULE_IDS as [string, ...string[]]);

export const businessTypeSchema = z.enum([
  "RESTAURANT",
  "RETAIL",
  "GENERAL_STORE",
  "WHOLESALE",
  "INSTALLMENT",
  "OTHER",
]);

export const statusSchema = z.enum(["ACTIVE", "INACTIVE"]);

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Must be a valid 6-digit hex color (e.g. #159A80)");

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(2, "Enter your username or email address"),
  password: z.string().min(1, "Password is required"),
  rememberMe: z.boolean().optional().default(false),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters")
      .max(100, "Password is too long"),
    confirmPassword: z.string().min(1, "Confirm your new password"),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const accessRequestSchema = z.object({
  businessName: z.string().trim().min(2, "Business name is required").max(120),
  contactName: z.string().trim().min(2, "Your name is required").max(100),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z.string().trim().min(7, "Enter a valid phone number").max(30),
  businessType: businessTypeSchema,
  branchCount: z.coerce.number().int().min(1).max(500).default(1),
  interestedModules: z.array(moduleIdEnum).optional().default([]),
  notes: z.string().trim().max(1000).optional().default(""),
});

export const createOrganizationWizardSchema = z.object({
  // Step 1: Business Details
  name: z.string().trim().min(2, "Business name is required").max(120),
  slug: z
    .string()
    .trim()
    .min(2, "Organization code is required")
    .max(60)
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens only"),
  businessType: businessTypeSchema,
  ownerName: z.string().trim().min(2, "Owner or contact name is required").max(100),
  email: z.string().trim().email("Enter a valid business email"),
  phone: z.string().trim().min(7, "Phone number is required").max(30),
  address: z.string().trim().max(250).optional().default(""),
  currency: z.string().trim().min(3).max(6).default("PKR"),
  timezone: z.string().trim().min(2).max(60).default("Asia/Karachi"),
  defaultBranchName: z.string().trim().min(2).max(80).default("Main Branch"),
  defaultBranchCode: z.string().trim().min(2).max(20).default("MAIN"),

  // Step 2: Admin Account
  adminName: z.string().trim().min(2, "Admin full name is required").max(100),
  adminUsername: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(50)
    .regex(/^[a-zA-Z0-9._-]+$/, "Letters, numbers, dots, underscores, or hyphens only"),
  adminEmail: z.string().trim().email("Enter a valid admin email"),
  adminPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100),

  // Step 3: Modules
  enabledModules: z.array(moduleIdEnum).min(1, "Select at least one module"),

  // Step 4: Branding
  logoUrl: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidLogoUrl(v), "Invalid or oversized logo image"),
  useCustomTheme: z.boolean().optional().default(false),
  primaryColor: hexColorSchema.optional().default("#159A80"),
  secondaryColor: hexColorSchema.optional().default("#0F766E"),
  extractedColors: z.array(hexColorSchema).optional().default([]),
});

export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  businessType: businessTypeSchema.optional(),
  ownerName: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().min(7).max(30).optional(),
  address: z.string().trim().max(250).optional(),
  currency: z.string().trim().min(3).max(6).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  status: statusSchema.optional(),
  allowedOrderTypes: z
    .array(z.enum(["DINE_IN", "TAKE_AWAY", "FOODPANDA_DELIVERY", "GENERAL_SALE"]))
    .min(1)
    .optional(),
});

export const updateBrandingSchema = z.object({
  useCustomTheme: z.boolean(),
  logoUrl: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidLogoUrl(v), "Invalid or oversized logo image"),
  primaryColor: hexColorSchema,
  primaryDarkColor: hexColorSchema.optional(),
  secondaryColor: hexColorSchema,
  softAccentColor: hexColorSchema.optional(),
  extractedColors: z.array(hexColorSchema).max(8).optional().default([]),
});

export const branchSchema = z.object({
  name: z.string().trim().min(2, "Branch name is required").max(100),
  code: z
    .string()
    .trim()
    .min(2, "Branch code is required")
    .max(20)
    .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, hyphens, or underscores"),
  address: z.string().trim().max(250).optional().default(""),
  phone: z.string().trim().max(30).optional().default(""),
  email: z
    .string()
    .trim()
    .email("Enter a valid email")
    .or(z.literal(""))
    .optional()
    .default(""),
  status: statusSchema.optional().default("ACTIVE"),
});

export const departmentSchema = z.object({
  name: z.string().trim().min(2, "Department name is required").max(100),
  branchId: z.string().trim().nullable().optional().default(null),
  description: z.string().trim().max(300).optional().default(""),
  status: statusSchema.optional().default("ACTIVE"),
});

export const createTeamMemberSchema = z.object({
  name: z.string().trim().min(2, "Full name is required").max(100),
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(50)
    .regex(/^[a-zA-Z0-9._-]+$/, "Letters, numbers, dots, underscores, or hyphens only"),
  email: z
    .string()
    .trim()
    .email("Enter a valid email")
    .or(z.literal(""))
    .optional()
    .default(""),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100),
  branchIds: z.array(z.string()).default([]),
  moduleAccess: z
    .array(
      z.object({
        moduleId: moduleIdEnum,
        canCreate: z.boolean().optional().default(false),
        canEdit: z.boolean().optional().default(false),
        canDelete: z.boolean().optional().default(false),
        canApprove: z.boolean().optional().default(false),
      })
    )
    .default([]),
  employeeRefId: z.string().trim().max(60).nullable().optional().default(null),
  status: statusSchema.optional().default("ACTIVE"),
});

export const updateTeamMemberSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().or(z.literal("")).optional(),
  branchIds: z.array(z.string()).optional(),
  moduleAccess: z
    .array(
      z.object({
        moduleId: moduleIdEnum,
        canCreate: z.boolean().optional().default(false),
        canEdit: z.boolean().optional().default(false),
        canDelete: z.boolean().optional().default(false),
        canApprove: z.boolean().optional().default(false),
      })
    )
    .optional(),
  employeeRefId: z.string().trim().max(60).nullable().optional(),
  status: statusSchema.optional(),
});

export const resetPasswordSchema = z.object({
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(100),
});
