import { z } from "zod";
import { isValidLogoUrl } from "@/lib/storage";

export const orderTypeSchema = z.enum([
  "DINE_IN",
  "TAKE_AWAY",
  "FOODPANDA_DELIVERY",
  "GENERAL_SALE",
]);

export const paymentMethodSchema = z.enum(["CASH", "CARD", "CREDIT", "EMI"]);

export const productCategorySchema = z.object({
  name: z.string().trim().min(2, "Category name is required").max(80),
  description: z.string().trim().max(300).optional().default(""),
  imageUrl: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidLogoUrl(v), "Invalid or oversized image"),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export const productUnitSchema = z.object({
  name: z.string().trim().min(1, "Unit name is required").max(60),
  symbol: z.string().trim().min(1, "Short symbol is required").max(16),
  description: z.string().trim().max(250).optional().default(""),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export const productVariationInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Variation name is required").max(80),
  sku: z
    .string()
    .trim()
    .min(2, "Variation SKU is required")
    .max(50)
    .regex(/^[A-Za-z0-9._-]+$/, "SKU may contain letters, numbers, dots, underscores, or hyphens"),
  unitId: z.string().nullable().optional().default(null),
  purchasePrice: z.coerce.number().min(0, "Purchase price cannot be negative"),
  salePrice: z.coerce.number().min(0, "Sale price cannot be negative"),
  initialStock: z.coerce.number().min(0).optional().default(0),
  minStockLevel: z.coerce.number().min(0).optional().default(5),
  imageUrl: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidLogoUrl(v), "Invalid image"),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
  conversionFactor: z.coerce.number().min(1).nullable().optional().default(null),
  baseUnitId: z.string().nullable().optional().default(null),
});

export const productInputSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(2, "Product SKU is required")
    .max(50)
    .regex(/^[A-Za-z0-9._-]+$/, "SKU may contain letters, numbers, dots, underscores, or hyphens"),
  name: z.string().trim().min(2, "Product name is required").max(120),
  categoryId: z.string().min(1, "Category is required"),
  unitId: z.string().min(1, "Unit is required"),
  description: z.string().trim().max(600).optional().default(""),
  imageUrl: z
    .string()
    .nullable()
    .optional()
    .refine((v) => isValidLogoUrl(v), "Invalid or oversized product image"),
  hasVariations: z.boolean().default(false),
  purchasePrice: z.coerce.number().min(0).default(0),
  salePrice: z.coerce.number().min(0).default(0),
  initialStock: z.coerce.number().min(0).optional().default(0),
  minStockLevel: z.coerce.number().min(0).optional().default(5),
  branchId: z.string().nullable().optional().default(null),
  variations: z.array(productVariationInputSchema).optional().default([]),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export const stockAdjustmentSchema = z.object({
  branchId: z.string().optional(),
  productId: z.string().min(1, "Product is required"),
  variationId: z.string().nullable().optional().default(null),
  movementType: z.enum([
    "STOCK_ADDITION",
    "STOCK_REDUCTION",
    "STOCK_ADJUSTMENT",
  ]),
  quantity: z.coerce.number().min(0, "Quantity cannot be negative"),
  reason: z.string().trim().min(2, "Reason is required").max(300),
});

export const inventoryRequestCreateSchema = z.object({
  branchId: z.string().optional(),
  productId: z.string().nullable().optional().default(null),
  productName: z.string().trim().min(2, "Product or item name is required").max(120),
  variationId: z.string().nullable().optional().default(null),
  variationName: z.string().trim().nullable().optional().default(null),
  requestedQuantity: z.coerce.number().min(1, "Quantity must be at least 1"),
  unitId: z.string().nullable().optional().default(null),
  unitName: z.string().trim().max(40).optional().default("Unit"),
  reason: z.string().trim().min(2, "Reason is required").max(400),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  preferredVendorId: z.string().nullable().optional().default(null),
});

export const inventoryRequestActionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "FULFILL"]),
  adminRemarks: z.string().trim().max(400).optional().default(""),
  receivedQuantity: z.coerce.number().min(1).optional(),
});

export const vendorInputSchema = z.object({
  name: z.string().trim().min(2, "Vendor name is required").max(120),
  companyName: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().min(6, "Phone number is required").max(30),
  email: z.string().trim().email("Valid email required").or(z.literal("")).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  contactPerson: z.string().trim().max(100).optional().default(""),
  notes: z.string().trim().max(500).optional().default(""),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export const purchaseReceiptCreateSchema = z.object({
  vendorId: z.string().min(1, "Vendor is required"),
  branchId: z.string().optional(),
  receiptReference: z.string().trim().min(2, "Receipt reference is required").max(60),
  receiptDate: z.string().optional(),
  paymentStatus: z.enum(["PAID", "PARTIAL", "UNPAID"]).default("PAID"),
  paidAmount: z.coerce.number().min(0).optional(),
  confirmImmediately: z.boolean().optional().default(false),
  notes: z.string().trim().max(500).optional().default(""),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variationId: z.string().nullable().optional().default(null),
        quantity: z.coerce.number().min(1, "Quantity must be at least 1"),
        purchasePrice: z.coerce.number().min(0, "Purchase price cannot be negative"),
      })
    )
    .min(1, "Add at least one item"),
});

export const openShiftSchema = z.object({
  branchId: z.string().optional(),
  openingCash: z.coerce.number().min(0, "Opening cash cannot be negative").default(0),
  openingNotes: z.string().trim().max(400).optional().default(""),
});

export const closeShiftSchema = z.object({
  actualCountedCash: z.coerce.number().min(0, "Counted cash cannot be negative"),
  closingNotes: z.string().trim().max(500).optional().default(""),
  carryForwardDrafts: z.boolean().optional().default(false),
});

export const discountInputSchema = z.object({
  name: z.string().trim().min(2, "Discount name is required").max(100),
  type: z.enum(["PERCENTAGE", "FIXED"]),
  value: z.coerce.number().positive("Value must be greater than zero"),
  startDate: z.string().nullable().optional().default(null),
  endDate: z.string().nullable().optional().default(null),
  minOrderAmount: z.coerce.number().min(0).optional().default(0),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export const tableInputSchema = z.object({
  branchId: z.string().optional(),
  tableNumber: z.string().trim().min(1, "Table number is required").max(20),
  name: z.string().trim().min(1, "Table name is required").max(60),
  capacity: z.coerce.number().int().min(1).max(50).default(4),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional().default("ACTIVE"),
});

export const cartItemInputSchema = z.object({
  productId: z.string().min(1),
  variationId: z.string().nullable().optional().default(null),
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1").max(10000),
});

export const draftInputSchema = z.object({
  branchId: z.string().optional(),
  orderType: orderTypeSchema,
  tableId: z.string().nullable().optional().default(null),
  discountId: z.string().nullable().optional().default(null),
  notes: z.string().trim().max(500).optional().default(""),
  items: z.array(cartItemInputSchema).min(1, "Cart cannot be empty"),
});

export const finalizeOrderSchema = z.object({
  branchId: z.string().optional(),
  idempotencyKey: z.string().trim().min(8, "Missing idempotency key").max(120),
  orderType: orderTypeSchema,
  tableId: z.string().nullable().optional().default(null),
  draftId: z.string().nullable().optional().default(null),
  discountId: z.string().nullable().optional().default(null),
  paymentMethod: paymentMethodSchema,
  cashReceived: z.coerce.number().min(0).nullable().optional().default(null),
  customerId: z.string().nullable().optional().default(null),
  creditDueDate: z.string().nullable().optional().default(null),
  emiPlan: z
    .object({
      downPayment: z.coerce.number().min(0).default(0),
      numberOfInstallments: z.coerce.number().int().min(1).max(120),
      frequency: z.enum(["MONTHLY", "WEEKLY", "BIWEEKLY"]).default("MONTHLY"),
      firstDueDate: z.string().min(8, "First due date is required"),
    })
    .nullable()
    .optional()
    .default(null),
  notes: z.string().trim().max(500).optional().default(""),
  items: z.array(cartItemInputSchema).min(1, "Cart cannot be empty"),
});

export const digitalMenuSettingsSchema = z.object({
  enabled: z.boolean(),
  tagline: z.string().trim().max(160).optional().default(""),
  welcomeMessage: z.string().trim().max(300).optional().default(""),
  visibleCategoryIds: z.array(z.string()).default([]),
  visibleProductIds: z.array(z.string()).default([]),
  showOutOfStock: z.boolean().default(true),
  allowCustomerNotes: z.boolean().default(true),
  defaultBranchId: z.string().nullable().optional().default(null),
});

export const publicOrderSubmitSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(120),
  tableNumber: z.string().trim().max(20).nullable().optional().default(null),
  branchCode: z.string().trim().max(20).nullable().optional().default(null),
  customerNotes: z.string().trim().max(400).optional().default(""),
  items: z.array(cartItemInputSchema).min(1, "Add at least one item to your order"),
});
