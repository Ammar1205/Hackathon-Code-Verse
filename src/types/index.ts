export type UserRole = "SUPER_ADMIN" | "ADMIN" | "TEAM_MEMBER";

export type BusinessType =
  | "RESTAURANT"
  | "RETAIL"
  | "GENERAL_STORE"
  | "WHOLESALE"
  | "INSTALLMENT"
  | "OTHER";

export type RecordStatus = "ACTIVE" | "INACTIVE";

export type AccessRequestStatus = "PENDING" | "CONTACTED" | "APPROVED" | "REJECTED";

export type OrderType =
  | "DINE_IN"
  | "TAKE_AWAY"
  | "FOODPANDA_DELIVERY"
  | "GENERAL_SALE";

export type PaymentMethod = "CASH" | "CARD" | "CREDIT" | "EMI";

export type StockMovementType =
  | "INITIAL_STOCK"
  | "STOCK_ADDITION"
  | "STOCK_REDUCTION"
  | "STOCK_ADJUSTMENT"
  | "SALE_DEDUCTION"
  | "SALE_RETURN"
  | "PURCHASE_RECEIPT"
  | "INVENTORY_REQUEST_FULFILLMENT";

export type InventoryRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "FULFILLED";

export type InventoryRequestPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type PurchasePaymentStatus = "PAID" | "PARTIAL" | "UNPAID";
export type PurchaseReceiptStatus = "DRAFT" | "CONFIRMED";

export type ShiftStatus = "OPEN" | "CLOSED";
export type DiscountType = "PERCENTAGE" | "FIXED";
export type TableOccupancyStatus = "AVAILABLE" | "OCCUPIED";
export type OrderDraftStatus = "ACTIVE" | "FINALIZED" | "CANCELLED";
export type OrderStatus = "COMPLETED" | "VOIDED" | "REFUNDED";
export type CustomerOrderRequestStatus = "PENDING_REVIEW" | "ACCEPTED" | "REJECTED";

// Stage 03 Types
export type CustomerType = "INDIVIDUAL" | "BUSINESS" | "WHOLESALE" | "REGULAR";
export type CreditTransactionType =
  | "CREDIT_SALE"
  | "REPAYMENT"
  | "OPENING_BALANCE"
  | "REVERSAL";
export type CreditRepaymentMethod = "CASH" | "CARD" | "OTHER";

export type InstallmentFrequency = "MONTHLY" | "WEEKLY" | "BIWEEKLY";
export type InstallmentPlanStatus =
  | "ACTIVE"
  | "COMPLETED"
  | "OVERDUE"
  | "CANCELLED";
export type ScheduledInstallmentStatus =
  | "PENDING"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE";

export type EmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERN";
export type EmployeeStatus = "ACTIVE" | "INACTIVE" | "ON_LEAVE" | "TERMINATED";

export const EMPLOYEE_STATUS_LABELS: Record<EmployeeStatus, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  ON_LEAVE: "On Leave",
  TERMINATED: "Terminated",
};

export type AttendanceStatus =
  | "PRESENT"
  | "ABSENT"
  | "LATE"
  | "ON_LEAVE"
  | "HALF_DAY";
export type AttendanceMethod = "CAMERA_VERIFIED" | "MANUAL";
export type AttendanceRequestType =
  | "ATTENDANCE_CORRECTION"
  | "MISSING_CHECK_IN"
  | "MISSING_CHECK_OUT"
  | "LEAVE_REQUEST";

export const ATTENDANCE_REQUEST_TYPE_LABELS: Record<
  AttendanceRequestType,
  string
> = {
  ATTENDANCE_CORRECTION: "Attendance Correction",
  MISSING_CHECK_IN: "Missing Check-In",
  MISSING_CHECK_OUT: "Missing Check-Out",
  LEAVE_REQUEST: "Leave Request",
};
export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED";

export type SalaryPaymentStatus = "PENDING" | "PARTIALLY_PAID" | "PAID";
export type ExpensePaymentStatus = "UNPAID" | "PARTIALLY_PAID" | "PAID";
export type ExpensePaymentMethod = "CASH" | "CARD" | "BANK_TRANSFER" | "OTHER";

export type FinancialEventType =
  | "CASH_SALE"
  | "CARD_SALE"
  | "CREDIT_SALE"
  | "CREDIT_REPAYMENT"
  | "EMI_SALE"
  | "EMI_DOWN_PAYMENT"
  | "INSTALLMENT_REPAYMENT"
  | "COGS_RECORDED"
  | "SALE_REFUND"
  | "COGS_REVERSAL"
  | "VENDOR_PURCHASE"
  | "VENDOR_PAYMENT"
  | "SALARY_ACCRUAL"
  | "SALARY_PAYMENT"
  | "EXPENSE_APPROVAL"
  | "EXPENSE_PAYMENT"
  | "OPENING_BALANCE"
  | "MANUAL_JOURNAL";

// Stage 04: Finance & Double-Entry Accounting Types
export type AccountCategory =
  | "ASSET"
  | "LIABILITY"
  | "EQUITY"
  | "REVENUE"
  | "EXPENSE";

export type NormalBalance = "DEBIT" | "CREDIT";

export type JournalPostingStatus = "POSTED" | "REVERSED";

export const ACCOUNT_CATEGORY_LABELS: Record<AccountCategory, string> = {
  ASSET: "Assets",
  LIABILITY: "Liabilities",
  EQUITY: "Equity",
  REVENUE: "Revenue",
  EXPENSE: "Expenses",
};

export const NORMAL_BALANCE_BY_CATEGORY: Record<AccountCategory, NormalBalance> = {
  ASSET: "DEBIT",
  EXPENSE: "DEBIT",
  LIABILITY: "CREDIT",
  EQUITY: "CREDIT",
  REVENUE: "CREDIT",
};

export type ModuleGroupId =
  | "operations"
  | "inventory"
  | "customers"
  | "human_resources"
  | "expenses"
  | "finance"
  | "analytics"
  | "administration";

export type ModuleId =
  // Operations
  | "pos_terminal"
  | "shift_management"
  | "order_desk"
  | "order_drafts"
  | "tables"
  | "discounts"
  | "digital_menu"
  // Inventory
  | "products"
  | "product_categories"
  | "product_units"
  | "inventory_requests"
  | "stock_movements"
  | "vendors"
  // Customers
  | "customers"
  | "customer_credit"
  | "installments"
  // Human Resources
  | "employees"
  | "attendance"
  | "overtime_requests"
  | "salary_payments"
  // Expenses
  | "my_expenses"
  | "expense_approvals"
  | "expense_payments"
  | "expense_categories"
  // Finance
  | "transactions"
  | "chart_of_accounts"
  // Analytics
  | "reports"
  // Administration
  | "team_management"
  | "organization"
  | "branches"
  | "departments";

export interface ModuleActionPermissions {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove?: boolean;
}

export interface SessionUser {
  id: string;
  name: string;
  username: string;
  email?: string;
  role: UserRole;
  organizationId: string | null;
  branchIds: string[];
  status: RecordStatus;
  employeeRefId?: string | null;
}

export interface BrandingPalette {
  useCustomTheme: boolean;
  logoUrl: string | null;
  primaryColor: string;
  primaryDarkColor: string;
  secondaryColor: string;
  softAccentColor: string;
  extractedColors: string[];
}

export interface AttendanceConfig {
  workStartTime: string; // HH:mm e.g. "09:00"
  workEndTime: string; // HH:mm e.g. "18:00"
  lateThresholdMinutes: number;
}

export interface SerializedOrganization {
  id: string;
  name: string;
  slug: string;
  businessType: BusinessType;
  ownerName: string;
  email: string;
  phone: string;
  address: string;
  logoUrl: string | null;
  currency: string;
  timezone: string;
  status: RecordStatus;
  isDemo: boolean;
  allowedOrderTypes: OrderType[];
  attendanceConfig?: AttendanceConfig;
  enabledModules: ModuleId[];
  branding: BrandingPalette;
  createdAt: string;
  updatedAt: string;
}

export interface SerializedBranch {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
  status: RecordStatus;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SerializedDepartment {
  id: string;
  organizationId: string;
  branchId: string | null;
  branchName?: string | null;
  name: string;
  description: string;
  status: RecordStatus;
  createdAt: string;
  updatedAt: string;
}

export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  RESTAURANT: "Restaurant & Cafe",
  RETAIL: "Retail Store",
  GENERAL_STORE: "General Store",
  WHOLESALE: "Wholesale & Distribution",
  INSTALLMENT: "Installment Business",
  OTHER: "General Business",
};

export const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  DINE_IN: "Dine In",
  TAKE_AWAY: "Take Away",
  FOODPANDA_DELIVERY: "Foodpanda Delivery",
  GENERAL_SALE: "General Sale",
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  CASH: "Cash",
  CARD: "Card",
  CREDIT: "Credit",
  EMI: "EMI / Installment",
};

export const CUSTOMER_TYPE_LABELS: Record<CustomerType, string> = {
  INDIVIDUAL: "Individual",
  BUSINESS: "Business",
  WHOLESALE: "Wholesale",
  REGULAR: "Regular",
};

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  FULL_TIME: "Full-Time",
  PART_TIME: "Part-Time",
  CONTRACT: "Contract",
  INTERN: "Intern",
};

export function defaultOrderTypesForBusiness(
  businessType: BusinessType
): OrderType[] {
  if (businessType === "RESTAURANT") {
    return ["DINE_IN", "TAKE_AWAY", "FOODPANDA_DELIVERY", "GENERAL_SALE"];
  }
  return ["GENERAL_SALE", "TAKE_AWAY"];
}
