# Ozorko — Multi-Tenant Business Management SaaS Platform

**One platform. Every business operation.**

Ozorko is a full-stack multi-tenant SaaS platform built with Next.js (App Router), TypeScript, Tailwind CSS, and MongoDB (Mongoose). It serves restaurants, retail stores, general stores, wholesale businesses, and installment-based businesses with strict organization isolation, modular entitlements, multi-branch structure, dynamic logo-based branding, complete inventory management, and full POS / QR ordering operations.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 with semantic CSS variable design system (Light, Dark, System + Dynamic Organization Branding)
- **Database:** MongoDB + Mongoose ODM with cached connections and transaction-safe writes
- **Authentication:** Credential-based login (`bcryptjs` + `jose` HTTP-only JWT cookies + DB `tokenVersion` verification)
- **Validation & Exports:** Zod, React Hook Form, Recharts, Lucide React, Sonner, `qrcode`

---

## Implemented Modules (Stages 01, 02, 03 & 04 — Complete MVP)

### Stage 01 — Platform Core & Multi-Tenant Foundation
- Commercial SaaS Landing Page (`/`), Business Access Request (`/request-access`), Split-screen Login (`/login`)
- Super Admin Console (`/super-admin`): Platform Overview, 4-step Organization Creation Wizard, Organizations CRUD, Module Entitlements, Access Requests, Platform Users, Settings
- Organization Workspace (`/workspace`): Organization Profile & Configurable Order Types, Dynamic Logo-Based Branding Studio, Branches CRUD, Departments CRUD, Team Access Management & Credential Resets, Account & Password Security

### Stage 02 — Inventory Management & Business Operations
- **Inventory Management (`/workspace/inventory/*`):**
  - Products & Multi-Variation SKUs (`products`) with branch-level stock, 6 KPIs, search/filters/pagination, image upload, and safe deletion
  - Product Categories (`categories`) and Custom Product Units (`units`)
  - Atomic Stock Movements Ledger (`movements`) preventing negative stock
  - Inventory Requests Workflow (`requests`): Team submit → Admin approve (stock unchanged) → Confirm actual received quantity (atomic stock-in, duplicate-safe) + Print / PDF / Excel export
  - Vendors & Purchase Receipts (`vendors`, `vendors/[id]`): Vendor detail, purchase history, receipt confirmation with stock-in and financial event references, printable receipts
- **Operations (`/workspace/*`):**
  - Branch Shift Management (`shifts`): 24h+ shifts without auto-midnight closing, duplicate shift prevention, live payment totals, cash reconciliation, draft carry-forward warning, immutable closing reports
  - Premium POS Terminal (`pos`): Split desktop/tablet layout, SKU & name search, category pills, bulk quantity entry, variation selector modal, server-validated integer minor-unit cart & discount calculations, idempotency-key duplicate order prevention, blocked checkout when no shift is open, 80mm thermal & A4 printable/PDF receipts
  - Discount Management (`discounts`): Percentage & fixed offers with schedule and minimum order rules
  - Restaurant Table Floor (`tables`): Visual Available/Occupied grid linked directly to POS drafts (hidden for non-restaurant orgs that don't enable `tables`)
  - Persistent Order Drafts (`drafts`): Held bills, occupied table drafts, and incoming QR add-on review queue
  - Central Order Desk (`orders`): Date/type/payment/staff filters, immutable historical item/price snapshots, receipt reprint, Excel export
  - Digital Menu & Public QR Ordering (`digital-menu`, public `/menu/[slug]`): Mobile-first guest ordering with custom organization branding, downloadable general & table-specific QR codes, rate limiting, server-side price validation, and safe routing into Order Drafts / pending staff review
  - Live Operations Overview Dashboard (`/workspace`): Real MongoDB aggregations for Today's Sales, Active Shift, Low Stock Alerts, Drafts/Tables, 7-day Sales Trend, Sales by Category, Payment Method Split, and Top Products

### Stage 03 — Customers, Credit, Installments, HR, Attendance, Payroll & Expenses
- **Customer Management (`/workspace/customers`, `/workspace/customers/[id]`):** Customer directory & overview KPIs, unique organization-scoped Customer IDs, duplicate phone warnings, tabbed customer profile (Orders, Credit Ledger, Installment Plans, Payment History), printable customer statements, CSV/PDF exports, safe delete protection when financial history exists.
- **Customer Credit & Receivables (`/workspace/customers/credit`):** Integrated POS Credit sales with admin-configured credit limit enforcement, due dates, overdue tracking, immutable append-only credit ledger, partial/full repayments (recorded as receivable collections, not new sales revenue), authorized admin reversal entries, printable repayment receipts.
- **Installment (EMI) Management (`/workspace/customers/installments`):** Integrated POS EMI checkout modal with down payment, frequency (`MONTHLY`/`BIWEEKLY`/`WEEKLY`), live schedule preview, exact integer minor-unit backend rounding, partial/full installment collection, overdue status tracking, printable receipts, zero-interest MVP plans.
- **HR & Employee Management (`/workspace/hr/employees`, `/workspace/hr/employees/[id]`):** 5-step employee creation wizard, sensitive personal & salary fields strictly restricted to authorized HR administrators, separate employee & authentication accounts linked cleanly via Team Management (`Create Login`) preventing multiple active logins per employee.
- **Attendance & Camera-Assisted Face Verification (`/workspace/hr/attendance`):** Daily/Monthly/Leave views, check-in/check-out with overnight shift support, organization timezone handling, configurable working hours & late thresholds, pre-window absent protection, and an optional on-device **Attendance Kiosk** for 1:1 claimed-identity verification with manual attendance fallback.
- **Attendance & Overtime Requests (`/workspace/hr/requests`):** Correction, missing check-in/out, leave, and overtime request workflows with admin approvals/rejections, automatic attendance/leave updates, approved overtime hour tracking (without auto-creating salary payments), and audit logging.
- **Payroll & Salary Payments (`/workspace/hr/payroll`):** Practical monthly salary sheets (explicit basic, allowances, overtime amount, authorized deductions), one record per employee per `YYYY-MM` period preventing duplicate payouts, partial/full disbursements, printable salary slips, payroll history, and CSV exports (no separate Payroll Settings module).
- **Expense Management (`/workspace/expenses/*`):** My Expenses (claim submission + receipt upload), Expense Approvals (self-approval blocked, non-cash accrual event), Expense Payments (approved expenses only, overpayment blocked, cash outflow event), Expense Categories (defaults + custom CRUD), and CSV/Print/PDF exports.
- **Financial Event Backbone (`FinancialEvent`):** Single-source deduplicated financial events across all operational types feeding the Stage 04 double-entry accounting engine.

### Stage 04 — Double-Entry Finance, Advanced Reports, Global Search & Demo Polish
- **Finance & Double-Entry Accounting (`/workspace/finance`, `/workspace/finance/accounts`):**
  - Automatic 19-account **Chart of Accounts** (Assets, Liabilities, Equity, Revenue, Expenses) with custom account CRUD and delete protection when postings exist.
  - Strict integer minor-unit **Double-Entry Engine** (`src/services/finance.service.ts`) enforcing `Total Debits === Total Credits`, immutable posted journals, offsetting reversal entries, controlled **Opening Balances** (offset to Owner Capital), and idempotent **Historical Event Reconciliation** when Finance is enabled later.
  - Automatic accounting integration across Cash/Card/Credit/EMI sales, real inventory **COGS** (`Dr COGS / Cr Inventory`), **Order Refunds & Restock** (`/api/workspace/orders/[id]/refund`), Vendor Purchases & **Vendor Payable Payments** (`/api/workspace/inventory/vendors/[id]/payments`), Expense Approval → Payment (zero double counting), and Payroll Accrual → Disbursement.
  - Live **Profit & Loss**, **Balance Sheet** (self-balancing with current Net Profit), **Trial Balance**, **General Ledger**, and **Cash Flow** views.
- **Centralized Reports & Analytics (`/workspace/reports`):** Module-gated Sales, Inventory, Customer/Credit/EMI, HR/Payroll, Expense, and Financial reports with date presets (`Today` through `This Year` + `Custom`), granularity (`Hourly`/`Daily`/`Weekly`/`Monthly`), safe previous-period deltas (never misleading when prior period is 0), and **Organization-Branded PDF, Print, and Excel CSV Exports**.
- **Global Search (`Ctrl/Cmd + K`) & Health Check (`/api/health`):** Debounced, keyboard-navigable tenant/branch/module-scoped search across Products, Customers, Orders, Employees, Vendors, Installments, and Journal Entries, plus a deployment-ready health endpoint.
- **Hackathon, Architecture, QA & Deployment Docs:** See [HACKATHON_SUBMISSION.md](./HACKATHON_SUBMISSION.md), [ARCHITECTURE.md](./ARCHITECTURE.md), [PITCH_SCRIPT.md](./PITCH_SCRIPT.md), [DEMO_GUIDE.md](./DEMO_GUIDE.md), [DEMO_SCRIPT.md](./DEMO_SCRIPT.md), [QA_REPORT.md](./QA_REPORT.md), [RELEASE_REPORT.md](./RELEASE_REPORT.md), and [DEPLOYMENT.md](./DEPLOYMENT.md).

---

## Biometric Privacy, Retention & Deletion Policy

- **Optional & Consent-First:** Face verification enrollment is completely optional; authorized manual attendance is always available. Explicit employee consent is required and timestamped (`consentGivenAt`) prior to enrollment.
- **Local Processing & Encryption at Rest:** Face descriptors are extracted locally in the browser (`src/lib/face-biometrics.ts`) without sending frames to external AI APIs. Raw camera images are discarded immediately after descriptor extraction and are never persisted or logged. Descriptors are encrypted server-side with **AES-256-GCM** (`src/lib/biometric-crypto.ts`) using `BIOMETRIC_ENCRYPTION_KEY` (falling back to `AUTH_SECRET`) and stored in a restricted `BiometricEnrollment` collection excluded from general employee APIs.
- **Security Limitations:** Local browser camera verification is assistive and does not guarantee anti-spoof/liveness protection; branch supervisors retain authorized manual attendance controls.
- **Deletion & Re-enrollment:** Authorized organization administrators can permanently delete an employee's biometric template at any time via **Employee Profile → Remove Biometric Data** (`DELETE /api/workspace/hr/employees/[id]/biometrics`), or replace it via consent-confirmed re-enrollment.

---

## MongoDB Deployment Requirement for Transactions

Order finalization, purchase receipt confirmation, and inventory request fulfillment run inside **MongoDB multi-document ACID transactions** (`src/lib/transactions.ts`).
- **Production / Staging:** Use a **MongoDB Replica Set** or **MongoDB Atlas** cluster (M0 free tier and above support multi-document transactions natively).
- **Standalone Local `mongod`:** If running a single non-replica-set local `mongod`, `runWithOptionalTransaction` detects error code `20` and safely falls back to atomic conditional updates (`quantity: { $gte: qty }`, atomic status locks) so local testing works without manual replica-set setup.

---

## Environment Setup

1. Copy `.env.example` to `.env.local`:

```powershell
Copy-Item .env.example .env.local
```

2. Configure required variables in `.env.local`:
   - `MONGODB_URI` — MongoDB Atlas or local MongoDB connection string
   - `AUTH_SECRET` — Random secret string (minimum 32 characters in production)
   - `NEXT_PUBLIC_APP_URL` — e.g. `http://localhost:3000`
   - `BIOMETRIC_ENCRYPTION_KEY` — Optional dedicated 32+ char secret for AES-256-GCM biometric template encryption (falls back to `AUTH_SECRET` if omitted)
   - `SEED_*` — Credentials used only by `npm run seed`

---

## Commands to Run

```powershell
npm install
npm run seed
npm run dev

# Safe demo reset (development only — requires explicit confirmation)
$env:CONFIRM_DEMO_RESET="YES"; npm run reset:demo; npm run seed

# Verification
npm run typecheck
npm run lint
npm test
npm run build
npm run start
```

### Seeded Demo Experience (`npm run seed`)
- **Super Admin** (`SEED_SUPER_ADMIN_*`)
- **Ozorko Demo Restaurant** (`SEED_DEMO_ADMIN_*` & restricted `SEED_DEMO_TEAM_*`): 5 categories, 9 products with pizza & beverage variations, 10 tables, 3 vendors, 3 discounts, 3 inventory requests, 1 confirmed purchase receipt, 6 historical/today orders, 1 active shift, 2 active table drafts, live public QR menu at `/menu/ozorko-demo-restaurant`, plus Stage 03 demo data (10 fictional customers, 2 credit accounts, 1 active + 1 completed EMI plan, 8 fictional employees across departments, daily attendance, pending attendance request, approved overtime request, salary records & payments, expense categories, 6 expenses across statuses, and sample `FinancialEvent`s — zero real biometric templates).
- **Metro Mart Express** (`SEED_RETAIL_ADMIN_*`, plus `metro.cashier` & `metro.inventory` using `SEED_DEMO_TEAM_PASSWORD`): Strictly **POS & Inventory** modules only (Finance, HR, Customers, Expenses, Tables, and Reports disabled) with stationery & electronics catalog, Binder Clips variations, custom units, vendor, active shift, and completed retail sales to demonstrate strict modular SaaS isolation.
