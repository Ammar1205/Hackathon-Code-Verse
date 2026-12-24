import type { ModuleGroupId, ModuleId } from "@/types";

export interface ModuleDefinition {
  id: ModuleId;
  group: ModuleGroupId;
  label: string;
  description: string;
  icon: string;
  route?: string;
  implemented: boolean;
  alwaysEnabledForAdmin?: boolean;
}

export interface ModuleGroupDefinition {
  id: ModuleGroupId;
  label: string;
  description: string;
  order: number;
}

export const MODULE_GROUPS: ModuleGroupDefinition[] = [
  {
    id: "operations",
    label: "Operations",
    description: "Point of sale, shifts, order intake, drafts, tables, discounts, and digital menus.",
    order: 1,
  },
  {
    id: "inventory",
    label: "Inventory",
    description: "Catalog management, categories, units, stock requests, movements, and vendors.",
    order: 2,
  },
  {
    id: "customers",
    label: "Customers",
    description: "Customer profiles, credit ledgers, and installment schedules.",
    order: 3,
  },
  {
    id: "human_resources",
    label: "Human Resources",
    description: "Staff records, daily attendance, overtime requests, and salary payments.",
    order: 4,
  },
  {
    id: "expenses",
    label: "Expenses",
    description: "Team expense claims, approval queues, categories, and payout tracking.",
    order: 5,
  },
  {
    id: "finance",
    label: "Finance",
    description: "Cashflow ledger, transactions, and chart of accounts.",
    order: 6,
  },
  {
    id: "analytics",
    label: "Analytics",
    description: "Operational, sales, inventory, and financial reporting.",
    order: 7,
  },
  {
    id: "administration",
    label: "Administration",
    description: "Organization settings, branches, departments, and team access.",
    order: 8,
  },
];

export const MODULE_REGISTRY: ModuleDefinition[] = [
  // Operations (Stage 02)
  {
    id: "pos_terminal",
    group: "operations",
    label: "POS Terminal",
    description: "Fast counter checkout, variations, discounts, Credit/EMI, and receipts.",
    icon: "MonitorSmartphone",
    route: "/workspace/pos",
    implemented: true,
  },
  {
    id: "shift_management",
    group: "operations",
    label: "Shift Management",
    description: "Branch shift opening, live sales tracking, cash reconciliation, and reports.",
    icon: "Clock",
    route: "/workspace/shifts",
    implemented: true,
  },
  {
    id: "order_desk",
    group: "operations",
    label: "Order Desk",
    description: "Centralized finalized orders, filters, receipts, and exports.",
    icon: "ClipboardList",
    route: "/workspace/orders",
    implemented: true,
  },
  {
    id: "order_drafts",
    group: "operations",
    label: "Order Drafts",
    description: "Held bills, active table drafts, and incoming QR order reviews.",
    icon: "FileEdit",
    route: "/workspace/drafts",
    implemented: true,
  },
  {
    id: "tables",
    group: "operations",
    label: "Tables",
    description: "Restaurant floor tables, occupancy tracking, and table-linked drafts.",
    icon: "UtensilsCrossed",
    route: "/workspace/tables",
    implemented: true,
  },
  {
    id: "discounts",
    group: "operations",
    label: "Discounts",
    description: "Promotional percentage and fixed discounts with date and minimum rules.",
    icon: "Percent",
    route: "/workspace/discounts",
    implemented: true,
  },
  {
    id: "digital_menu",
    group: "operations",
    label: "Digital Menu",
    description: "Public mobile-first QR catalog and table-specific QR ordering.",
    icon: "QrCode",
    route: "/workspace/digital-menu",
    implemented: true,
  },

  // Inventory (Stage 02)
  {
    id: "products",
    group: "inventory",
    label: "Products",
    description: "Product catalog, variations, pricing, and branch stock quantities.",
    icon: "Package",
    route: "/workspace/inventory/products",
    implemented: true,
  },
  {
    id: "product_categories",
    group: "inventory",
    label: "Product Categories",
    description: "Organization-specific product categories for inventory and POS.",
    icon: "FolderTree",
    route: "/workspace/inventory/categories",
    implemented: true,
  },
  {
    id: "product_units",
    group: "inventory",
    label: "Product Units",
    description: "Custom measurement units, short symbols, and SKU standards.",
    icon: "Scale",
    route: "/workspace/inventory/units",
    implemented: true,
  },
  {
    id: "inventory_requests",
    group: "inventory",
    label: "Inventory Requests",
    description: "Team replenishment requests, approvals, and confirmed stock fulfillment.",
    icon: "PackagePlus",
    route: "/workspace/inventory/requests",
    implemented: true,
  },
  {
    id: "stock_movements",
    group: "inventory",
    label: "Stock Movements",
    description: "Complete audit ledger of additions, reductions, adjustments, and sales.",
    icon: "ArrowUpDown",
    route: "/workspace/inventory/movements",
    implemented: true,
  },
  {
    id: "vendors",
    group: "inventory",
    label: "Vendors",
    description: "Suppliers, purchase receipts, stock-in confirmations, and balances.",
    icon: "Truck",
    route: "/workspace/inventory/vendors",
    implemented: true,
  },

  // Customers (Stage 03 Implemented)
  {
    id: "customers",
    group: "customers",
    label: "Customers",
    description: "Customer overview, directory, purchase history, and profiles.",
    icon: "Users",
    route: "/workspace/customers",
    implemented: true,
  },
  {
    id: "customer_credit",
    group: "customers",
    label: "Customer Credit",
    description: "Receivable balances, credit limits, repayments, and immutable statements.",
    icon: "CreditCard",
    route: "/workspace/customers/credit",
    implemented: true,
  },
  {
    id: "installments",
    group: "customers",
    label: "Installments",
    description: "EMI installment plans, schedules, upcoming/overdue dues, and collections.",
    icon: "CalendarClock",
    route: "/workspace/customers/installments",
    implemented: true,
  },

  // Human Resources (Stage 03 Implemented)
  {
    id: "employees",
    group: "human_resources",
    label: "Employees",
    description: "Employee profiles, onboarding wizard, face enrollment, and team linking.",
    icon: "UserCheck",
    route: "/workspace/hr/employees",
    implemented: true,
  },
  {
    id: "attendance",
    group: "human_resources",
    label: "Attendance",
    description: "Daily/monthly attendance, camera-assisted kiosk, leaves, and reports.",
    icon: "CalendarCheck",
    route: "/workspace/hr/attendance",
    implemented: true,
  },
  {
    id: "overtime_requests",
    group: "human_resources",
    label: "Attendance & Overtime",
    description: "Corrections, missing punches, leave requests, and overtime approvals.",
    icon: "Timer",
    route: "/workspace/hr/requests",
    implemented: true,
  },
  {
    id: "salary_payments",
    group: "human_resources",
    label: "Salary Payments",
    description: "Monthly payroll calculation, partial/full salary payouts, and salary slips.",
    icon: "Banknote",
    route: "/workspace/hr/payroll",
    implemented: true,
  },

  // Expenses (Stage 03 Implemented)
  {
    id: "my_expenses",
    group: "expenses",
    label: "My Expenses",
    description: "Submit operational expense claims with receipt uploads and track status.",
    icon: "Receipt",
    route: "/workspace/expenses/my",
    implemented: true,
  },
  {
    id: "expense_approvals",
    group: "expenses",
    label: "Expense Approvals",
    description: "Review, approve, or reject submitted team expense claims.",
    icon: "CheckSquare",
    route: "/workspace/expenses/approvals",
    implemented: true,
  },
  {
    id: "expense_payments",
    group: "expenses",
    label: "Expense Payments",
    description: "Record partial or full payouts on approved expenses and export reports.",
    icon: "Wallet",
    route: "/workspace/expenses/payments",
    implemented: true,
  },
  {
    id: "expense_categories",
    group: "expenses",
    label: "Expense Categories",
    description: "Manage standard and custom organization expense categories.",
    icon: "Tag",
    route: "/workspace/expenses/categories",
    implemented: true,
  },

  // Finance (Stage 04 Implemented)
  {
    id: "transactions",
    group: "finance",
    label: "Finance & Ledger",
    description: "Financial overview, double-entry journal, general ledger, P&L, and balance sheet.",
    icon: "ArrowLeftRight",
    route: "/workspace/finance",
    implemented: true,
  },
  {
    id: "chart_of_accounts",
    group: "finance",
    label: "Chart of Accounts",
    description: "Manage organization accounts for assets, liabilities, equity, revenue, and expenses.",
    icon: "Landmark",
    route: "/workspace/finance/accounts",
    implemented: true,
  },

  // Analytics (Stage 04 Implemented)
  {
    id: "reports",
    group: "analytics",
    label: "Reports & Analytics",
    description: "Sales, inventory, customer, HR, expense, and financial reports with CSV/PDF exports.",
    icon: "BarChart3",
    route: "/workspace/reports",
    implemented: true,
  },

  // Administration (Stage 01)
  {
    id: "team_management",
    group: "administration",
    label: "Team Management",
    description: "Create team logins from employees, assign branches, and scope modules.",
    icon: "UserCog",
    route: "/workspace/team",
    implemented: true,
    alwaysEnabledForAdmin: true,
  },
  {
    id: "organization",
    group: "administration",
    label: "Organization & Branding",
    description: "Business profile, regional settings, logo, and dynamic theme.",
    icon: "Building2",
    route: "/workspace/organization",
    implemented: true,
    alwaysEnabledForAdmin: true,
  },
  {
    id: "branches",
    group: "administration",
    label: "Branches",
    description: "Manage store locations, branch codes, and contact details.",
    icon: "GitBranch",
    route: "/workspace/branches",
    implemented: true,
    alwaysEnabledForAdmin: true,
  },
  {
    id: "departments",
    group: "administration",
    label: "Departments",
    description: "Organize teams into operational departments across branches.",
    icon: "Layers",
    route: "/workspace/departments",
    implemented: true,
    alwaysEnabledForAdmin: true,
  },
];

export const MODULE_MAP: Record<ModuleId, ModuleDefinition> = MODULE_REGISTRY.reduce(
  (acc, mod) => {
    acc[mod.id] = mod;
    return acc;
  },
  {} as Record<ModuleId, ModuleDefinition>
);

export const ALL_MODULE_IDS: ModuleId[] = MODULE_REGISTRY.map((m) => m.id);

export const ADMIN_CORE_MODULES: ModuleId[] = [
  "organization",
  "branches",
  "departments",
  "team_management",
];

export const MODULE_PRESETS: Record<
  string,
  { label: string; description: string; modules: ModuleId[] }
> = {
  restaurant: {
    label: "Restaurant Suite",
    description: "POS, shifts, order desk, drafts, tables, discounts, digital menu, inventory, customers, HR, payroll, expenses, finance, and reports.",
    modules: [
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
      "salary_payments",
      "my_expenses",
      "expense_approvals",
      "expense_payments",
      "expense_categories",
      "transactions",
      "chart_of_accounts",
      "reports",
      "team_management",
      "organization",
      "branches",
      "departments",
    ],
  },
  pos_inventory: {
    label: "Retail POS & Inventory",
    description: "Streamlined retail setup with POS checkout, shifts, orders, drafts, discounts, products, stock, and vendors.",
    modules: [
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
      "organization",
      "branches",
      "departments",
      "team_management",
    ],
  },
  installment_business: {
    label: "Installment & Credit",
    description: "Customers, credit ledger, installment plans, inventory, POS, and finance.",
    modules: [
      "pos_terminal",
      "shift_management",
      "order_desk",
      "order_drafts",
      "discounts",
      "products",
      "product_categories",
      "product_units",
      "stock_movements",
      "vendors",
      "customers",
      "customer_credit",
      "installments",
      "transactions",
      "chart_of_accounts",
      "reports",
      "organization",
      "branches",
      "departments",
      "team_management",
    ],
  },
  full_suite: {
    label: "Full Ozorko Suite",
    description: "Enable all platform modules for multi-branch operations.",
    modules: [...ALL_MODULE_IDS],
  },
};

export function isValidModuleId(id: string): id is ModuleId {
  return id in MODULE_MAP;
}

export function getModulesByGroup() {
  return MODULE_GROUPS.map((group) => ({
    ...group,
    modules: MODULE_REGISTRY.filter((m) => m.group === group.id),
  }));
}
