# Ozorko — Hackathon Submission

## PROJECT NAME
**Ozorko**

## TAGLINE
**One Platform. Every Business.**

---

## PROBLEM STATEMENT
Small and medium businesses—restaurants, retail stores, general stores, wholesalers, and installment dealers—rarely operate from a single source of truth. Instead, they stitch together disconnected point-of-sale counters, error-prone spreadsheets for stock counts, paper notebooks for customer credit and EMI installments, separate attendance registers, and manual accounting books.

This fragmentation creates four recurring operational failures:
1. **Inventory drift & overselling** because sales and supplier stock receipts are not atomically synced to branch stock.
2. **Untracked receivables & double-counted revenue** when credit repayments or installment collections are logged manually.
3. **Zero multi-branch visibility or access control**, exposing sensitive payroll and financial figures to counter staff.
4. **Bloated software pricing**, forcing small retail shops to pay for complex modules (or restaurant features) they never use.

---

## SOLUTION
**Ozorko** is a modular, multi-tenant business management SaaS platform that unifies **POS, Inventory, Customer Credit, Installments (EMI), HR & Attendance, Payroll, Expenses, Double-Entry Finance, and Executive Reporting** inside one connected workspace.

A platform **Super Admin** provisions isolated organizations and enables only the modules each business needs—so a restaurant gets dine-in tables and a public QR digital menu, while a retail shop runs a lean POS + Inventory workspace without disabled modules cluttering its UI or leaking via direct URLs.

---

## KEY IMPLEMENTED FEATURES

### Platform & Multi-Tenant Core
- **Super Admin Console (`/super-admin`):** Platform metrics, 4-step Organization Creation Wizard, Organization CRUD, per-organization Module Entitlements, B2B Access Request inbox, Platform Users view, and authorized workspace switching.
- **Organization Administration (`/workspace`):** Organization profile, configurable order types per business type, Multi-Branch CRUD, Department CRUD, and Team Management with granular branch + module action permissions (`canView`, `canCreate`, `canEdit`, `canDelete`, `canApprove`).
- **Dynamic Logo-Based Organization Branding:** Upload a business logo, automatically extract dominant palette colors, preview accessible Light & Dark mode themes, adjust colors manually, and persist per organization in MongoDB.

### Operations & Restaurant Workflows
- **POS Terminal (`/workspace/pos`):** Split desktop/tablet layout, SKU/name search, category filters, bulk quantity entry, product variation selector modal, server-validated discounts, integer minor-unit monetary math, idempotency-key duplicate checkout prevention, Cash/Card/Credit/EMI payment recording, active shift enforcement, and 80mm thermal / A4 printable & PDF receipts.
- **Shift Management (`/workspace/shifts`):** Branch-specific shifts supporting 24h+ operation (no forced midnight auto-close), live payment breakdown, cash reconciliation, draft carry-forward warning, and immutable closing reports.
- **Order Desk, Refunds, Drafts, Tables & Digital QR Menu:** Persistent held drafts, visual floor table occupancy grid, Order Desk with immutable line-item & cost snapshots + auditable order refunds/restock, and public mobile-first QR ordering (`/menu/[slug]`) routing guest orders safely into staff review without auto-finalizing sales.

### Inventory & Suppliers
- **Products, Categories, Custom Units & Variations:** Simple and multi-variation SKUs (e.g. Small/Medium/Large or Piece/Pack/Box) with branch-level stock quantities, low-stock thresholds, and purchase/retail valuation.
- **Atomic Stock Movements & Inventory Requests:** Immutable stock ledger preventing negative stock; team replenishment request → admin approval → confirmed stock-in fulfillment.
- **Vendors & Purchase Receipts:** Supplier profiles, purchase receipt confirmation with atomic stock-in, and vendor payable settlements.

### Customers, Credit & Installments (EMI)
- **Customer Directory & Tabbed Profile (`/workspace/customers`):** Unique org-scoped Customer IDs, duplicate phone warnings, safe delete guard when financial history exists, purchase/credit/installment/payment tabs, and printable statements.
- **Customer Credit Ledger (`/workspace/customers/credit`):** POS credit checkout with admin-enforced credit limits, overdue tracking, immutable append-only ledger, partial/full repayments (recorded as receivable collections, never new revenue), and admin reversals.
- **Installments (`/workspace/customers/installments`):** POS EMI modal with down payment, frequency (`MONTHLY`/`BIWEEKLY`/`WEEKLY`), live schedule preview, exact backend integer rounding, partial/full collection allocation, and overdue status detection.

### HR, Attendance, Payroll & Expenses
- **Employees (`/workspace/hr/employees`):** 5-step onboarding wizard, sensitive personal/salary fields restricted strictly to HR admins, separate Employee & User login linking via Team Management (`Create Login`) preventing multiple logins per employee.
- **Attendance & Optional Camera Kiosk (`/workspace/hr/attendance`):** Daily/monthly/leave logs, overnight shift checkout support, configurable working hours & late thresholds, plus optional on-device camera face capture with AES-256-GCM encrypted descriptors, explicit consent, and manual attendance fallback.
- **Attendance & Overtime Requests (`/workspace/hr/requests`):** Corrections, missing punches, leaves, and approved overtime hours.
- **Payroll (`/workspace/hr/payroll`):** Monthly (`YYYY-MM`) salary sheets with explicit allowances/overtime/deductions, single-record duplicate prevention, full/partial salary payouts, and printable salary slips.
- **Expense Management (`/workspace/expenses/*`):** My Expenses + receipt upload, Expense Approvals (self-approval blocked), Expense Payments (approved-only, overpayment blocked), and Expense Categories.

### Double-Entry Finance, Reports & Global Search
- **Finance & Chart of Accounts (`/workspace/finance`, `/workspace/finance/accounts`):** 19-account default COA + custom accounts, strict double-entry engine (`Total Debits === Total Credits`), immutable journals + reversals, Opening Balances, idempotent Historical Event Reconciliation, live **Profit & Loss**, **Balance Sheet**, **Trial Balance**, **General Ledger**, and **Cash Flow**.
- **Centralized Reports & Branded Exports (`/workspace/reports`):** Module-gated Sales, Inventory, Customer, HR, Expense, and Financial analytics with date presets, granularity, safe period deltas, and organization-branded PDF, Print, and Excel-compatible CSV exports.
- **Global Search (`Ctrl/Cmd + K`) & Health Check (`/api/health`):** Debounced, keyboard-navigable tenant/branch/module-scoped search across workspace records.

---

## INNOVATION
1. **True Modular Multi-Tenancy:** Every module is centrally registered and enforced at three layers—sidebar rendering, direct URL route guards in `WorkspaceShell`, and server-side `requireModuleAccess` API checks. Organizations pay for and see only what they enable.
2. **Dynamic Logo-Driven Branding Engine:** Automatically extracts dominant brand colors from any uploaded business logo and generates readable, accessible Light & Dark mode workspace palettes without clashing text surfaces.
3. **Connected Event-to-Accounting Pipeline:** Operational sales (with actual recorded COGS), refunds, credit repayments, EMI collections, vendor purchases, payroll accruals, and expense approvals flow through a deduplicated `FinancialEvent` layer straight into balanced double-entry journals—never double-counting revenue or expenses, and never forcing Finance on POS-only tenants.
4. **Privacy-Respecting Local Biometrics:** Optional attendance verification processes descriptors locally in the browser and stores only AES-256-GCM encrypted templates with explicit consent and instant removal—zero external AI APIs and honest manual fallback.

---

## TARGET AUDIENCE
- **Restaurants, Cafes & Cloud Kitchens** (POS, tables, QR menu, kitchen stock, staff shifts)
- **Retail & General Stores** (fast counter POS, multi-unit/variation inventory, vendor purchases)
- **Wholesale & Distribution Businesses** (bulk quantity POS, multi-branch stock, customer credit limits & aging)
- **Installment & Appliance Dealers** (down payments, zero-interest EMI schedules, overdue collection tracking)
- **Growing Multi-Branch SMBs** needing unified HR, payroll, expenses, and double-entry accounting without enterprise ERP complexity

---

## TECH STACK
- **Framework:** Next.js 15 (App Router, Full-Stack Monolith)
- **Frontend:** React 19, TypeScript 5.8, Tailwind CSS v4, Lucide React, Recharts, Sonner, React Hook Form
- **Backend & Validation:** Next.js Route Handlers, Service Layer (`src/services/*`), Zod, `bcryptjs`, `jose` (HS256 HTTP-only JWT sessions), `qrcode`
- **Database:** MongoDB + Mongoose ODM (multi-document ACID transactions on MongoDB Atlas / replica sets)
- **Deployment Target:** Vercel (Next.js) + MongoDB Atlas

---

## BUSINESS MODEL (PROPOSED — NOT YET BILLED IN-APP)
*Note: The subscription tiers below represent Ozorko's proposed commercial SaaS model; automated billing/payment gateway collection is planned for post-hackathon commercialization and is not implemented in this MVP.*

- **Starter Plan (Proposed — POS + Inventory):** Targeted at single-branch retail and general stores needing counter POS, shifts, products, stock movements, and vendors.
- **Growth Plan (Proposed — Operations + Customers + Expenses):** Adds multi-branch support, restaurant tables & QR digital menu, customer credit, installment schedules, and expense approvals.
- **Enterprise / Full Suite (Proposed — All Modules + Finance & HR):** Adds full HR, attendance, payroll, double-entry accounting, Chart of Accounts, and executive reporting, priced per branch and enabled module bundle.

---

## FUTURE SCOPE (NOT YET IMPLEMENTED)
- Automated subscription billing & SaaS plan invoicing (Stripe / local billing integration)
- External payment gateway integrations (card terminal / online checkout providers)
- External object storage adapter (Cloudflare R2 / AWS S3) for high-volume media uploads
- Thermal ESC/POS direct Bluetooth/USB printer bridge and barcode scanner hardware profiles
- Multi-currency exchange rate conversion, tax/GST filing templates, and fiscal year period closing locks
- Native mobile companion app for field sales and warehouse stocktakes
