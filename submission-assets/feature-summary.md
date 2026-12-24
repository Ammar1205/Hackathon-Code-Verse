# Ozorko — Verified Feature Summary

Every feature listed below is implemented in the codebase (`src/`) and backed by MongoDB/Mongoose models, server-side tenant/role guards, and Next.js Route Handlers.

## 1. Platform Core & Multi-Tenancy
- **Public Marketing Landing Page (`/`)**: Product-focused SaaS landing page with direct links to **Login to Workspace** (`/login`), **Explore Demo** (`/demo`), and **Request Business Access** (`/request-access`, persisted in `BusinessAccessRequest`).
- **Role-Based Access Control (3 Roles)**: `SUPER_ADMIN`, `ADMIN` (Organization Admin), and `TEAM_MEMBER`, authenticated via HTTP-only signed JWT sessions (`jose`) and `bcryptjs` password hashes. Public admin self-registration is disabled.
- **Strict Tenant & Branch Isolation**: Every organization-owned MongoDB collection is scoped by `organizationId`, enforced server-side via `requireWorkspaceContext` and `requireModuleAccess` (never trusting client-supplied org IDs). Disabled modules are blocked on both API routes and direct URL navigation.
- **Super Admin Console (`/super-admin`)**: Platform overview metrics, 4-step Organization Creation Wizard (Business Details, Admin Credentials, Module Selection, Branding), organization status toggles, module registry management, access request review, and safe workspace entry.
- **Dynamic Organization Branding**: Upload a business logo (stored cleanly in MongoDB via validated data URLs for Vercel compatibility), extract dominant palette colors automatically, preview and fine-tune Light/Dark CSS variable themes, or reset to Ozorko Sea Green (`#159A80`).
- **Restricted Judge Demo Experience (`/demo`)**: One-click entry into two isolated demo tenants (**Ozorko Demo Restaurant — Full Suite** vs. **Metro Mart Express — POS & Inventory Only**) using dedicated restricted `TEAM_MEMBER` accounts (`judge.*`) with an in-app Demo Switcher and optional Guided Product Tour.

## 2. Operations & POS
- **Shift Management**: Branch-specific shifts (up to 24 hours, no forced midnight auto-close), opening cash tracking, live payment breakdown, closing cash count variance, and outstanding draft warnings. POS sales are blocked unless an active shift exists.
- **POS Terminal**: Fast desktop/tablet checkout with SKU/category search, variation selection modal, server-validated discounts, idempotency keys against duplicate clicks, Cash/Card/Credit/EMI payment recording, and printable 80mm thermal / A4 receipts.
- **Order Desk, Refunds & Order Drafts**: Order history with auditable refunds/restock (preserving original orders) and MongoDB-persisted drafts with stock/price revalidation at finalization.
- **Restaurant Tables & Public QR Digital Menu (`/menu/[slug]`)**: Configurable branch floor tables with availability status and a tenant-branded public read-only QR menu exposing zero private records.

## 3. Inventory & Procurement
- **Products, Categories, Units & Variations**: Organization-scoped categories and custom units; simple products and multi-variation products with per-branch stock tracking and unique SKUs.
- **Immutable Stock Movements**: Atomic stock updates recording previous quantity, delta, new quantity, branch, staff member, and reference; negative stock prevented by default.
- **Team Inventory Requests**: Team members submit replenishment requests; Admins approve, reject, or confirm received quantities (stock increases only upon confirmed receipt).
- **Vendors & Purchase Receipts**: Vendor directory, purchase receipt confirmation (preventing duplicate receipt posting), stock increments, and vendor payment tracking.

## 4. Customers, Credit & Installments (EMI)
- **Customer Directory & Profiles**: Customer CRUD with credit limits, opening balances, duplicate phone warnings, and tabbed order/credit/installment/payment history.
- **Customer Credit Ledger**: POS credit sales validated against credit limits, partial/full repayments recorded as receivable collections (not duplicate revenue), overdue tracking, and immutable ledger entries with reversal support.
- **Installment Plans (EMI)**: Straightforward zero-interest schedules computed server-side from POS checkout (down payment, exact rounding across installments, partial/full installment collections, overdue status).

## 5. Human Resources, Attendance, Payroll & Expenses
- **Employees & Decoupled Team Logins**: Employee directory separated from authentication; Admins explicitly create linked team logins via Team Management (preventing duplicate active logins per employee).
- **Attendance & Local Camera Kiosk**: Daily check-in/out, working-hour calculation, late thresholds, leave/overtime/correction requests, and optional employee-ID-claimed camera face verification with AES-256-GCM encrypted local templates (no external biometric APIs) plus authorized manual fallback.
- **Payroll**: Salary generation, finalization, payment recording with duplicate-payment protection, and printable payslips.
- **Expenses**: Multi-stage workflow (`My Expenses` → `Approvals` → `Payments`) so pending/rejected claims never distort financial totals and paid claims cannot be paid twice.

## 6. Double-Entry Finance & Centralized Reports
- **19-Account Chart of Accounts & Double-Entry Engine**: Automatically seeded when Finance is enabled; integer minor currency units (`minor` / paisa) prevent floating-point drift; rejects unbalanced entries; immutable journals with reversal entries; Opening Balances and idempotent Historical Reconciliation.
- **Automatic Event Integration**: Sales (Cash/Card/Credit/EMI + COGS), credit/EMI collections, inventory purchases, vendor payments, expenses, payroll, and refunds automatically post balanced journal entries when Finance is enabled—without making Finance mandatory for POS or Inventory.
- **Financial Statements & Analytics Reports**: Profit & Loss, Balance Sheet, Trial Balance, General Ledger, Cash Flow, plus Sales, Inventory, Customer, Employee, and Expense reports filtered by date presets, branch, and category, with **Branded PDF/Print** and **Excel-compatible CSV** exports.
