# Ozorko — Judge FAQ

All answers below reflect the actual verified implementation in the Ozorko repository.

---

### 1. What is Ozorko?
Ozorko is a multi-tenant, modular business management SaaS platform built with Next.js App Router, TypeScript, Tailwind CSS, and MongoDB/Mongoose. It unifies POS, inventory, vendors, restaurant tables/QR menus, customer credit, EMI installments, HR attendance/payroll, expenses, double-entry finance, and reports in one tenant-isolated workspace.

### 2. How is Ozorko different from a normal POS?
A traditional POS only prints bills. Ozorko connects every checkout directly to branch stock ledgers, customer credit limits, zero-interest installment schedules, shift cash reconciliation, balanced double-entry journal entries (including COGS), and live financial statements—while letting businesses enable only the modules they actually need.

### 3. How does multi-tenancy work?
Every tenant-owned collection in MongoDB stores an indexed `organizationId` (and `branchId` where applicable). Every API route resolves the authenticated user's session via `requireWorkspaceContext` on the server and scopes all queries to that verified `organizationId`.

### 4. How can different businesses use the same platform?
Ozorko models business capabilities as toggleable modules in a central registry (`src/config/modules.ts`), supports configurable order types (so retail stores are not forced to see Dine-In or Foodpanda options), custom product units, variations, and dynamic logo-driven branding.

### 5. How are modules enabled or disabled?
The Super Admin toggles modules per organization via `OrganizationModule` records during the 4-step onboarding wizard or Module Management console. Organization Admins can only grant Team Members access within the organization's enabled modules. Disabled modules are hidden in navigation, blocked by direct URL guards in `WorkspaceShell`, and rejected with `403` by `requireModuleAccess` on the backend.

### 6. How does organization branding work?
In **Settings → Branding**, an Admin uploads a logo (stored as a validated data URL in MongoDB for serverless compatibility). Ozorko extracts dominant brand colors in the browser, generates accessible complementary Light and Dark palettes, lets the Admin preview or fine-tune them, persists them to `BrandingSettings`, and injects CSS variables across buttons, active nav states, charts, and PDF reports.

### 7. How does inventory update after a sale?
During POS checkout, the backend validates active shift status, prices, discounts, and available branch stock, then atomically deducts stock and records an immutable `StockMovement` (previous quantity, delta, new quantity, branch, cashier, and order reference). Draft orders never deduct stock until finalized, and negative stock is prevented by default.

### 8. How are customer credit and installments handled?
Credit sales validate against the customer's credit limit and post a debit entry to `CustomerCreditLedger`. EMI sales require customer selection, compute a zero-interest schedule on the server with exact rounding, record the down payment, and create an `InstallmentPlan`. Subsequent credit or EMI repayments reduce receivables rather than inflating sales revenue again.

### 9. How does Ozorko prevent cross-organization data access?
Never trusting client-supplied `organizationId` values. Session cookies are signed with `jose` (`HTTP-only`), decoded server-side, checked for active user and organization status, and enforced in every Mongoose filter. Even the public `/menu/[slug]` route returns strictly read-only active menu items and org branding.

### 10. What is the business model?
*(Proposed SaaS model — billing integration is future scope, not implemented in the MVP)*: Modular tiered monthly subscriptions per organization and branch—e.g., Core POS & Inventory tier, Growth tier adding Customers/Credit/Installments & HR/Expenses, and Full Suite tier adding Double-Entry Finance & Advanced Reports.

### 11. What makes Ozorko scalable?
A clean modular monolith in Next.js App Router with cached serverless MongoDB connections, compound tenant indexes (`organizationId` + `branchId` / `sku` / `createdAt`), integer minor currency units (`minor`) avoiding floating-point errors, idempotency keys on financial writes, and decoupled `FinancialEvent` posting that allows modules to evolve independently.

### 12. What is implemented today vs. future scope?
- **Implemented today**: Multi-tenancy, 3-role RBAC, 4-step Super Admin onboarding, dynamic logo branding, shift-guarded POS (Cash/Card/Credit/EMI), Inventory with variations/movements/requests/vendors/purchases, Tables & public QR menu, Customers/Credit/Installments, Employees/Attendance/local encrypted camera verification/Payroll, Expenses, 19-account Double-Entry Finance with P&L/Balance Sheet/Trial Balance/Cash Flow, Centralized Reports with PDF/CSV exports, and Restricted Judge Demo mode.
- **Future scope**: Automated SaaS subscription billing (Stripe), live payment gateway integrations, external cloud object storage (S3/R2), native thermal ESC/POS printer bridge, and multi-currency FX consolidation.
