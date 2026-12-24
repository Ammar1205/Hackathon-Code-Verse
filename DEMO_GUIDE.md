# Ozorko — Hackathon Demo Guide (5–7 Minute Walkthrough)

This guide outlines a reliable, repeatable 5–7 minute demonstration of **Ozorko** covering multi-tenancy, module entitlements, branding, POS checkout, inventory, customer credit/installments, expenses, double-entry accounting, reports, and strict limited-module isolation.

---

## 1. Pre-Demo Preparation

1. Copy `.env.example` to `.env.local` and configure:
   - `MONGODB_URI` (MongoDB Atlas M0+ cluster or local replica set)
   - `AUTH_SECRET` (32+ random characters)
   - `NEXT_PUBLIC_APP_URL=http://localhost:3000`
   - `SEED_*` demo account passwords
2. Seed consistent demo data (idempotent — safe to re-run):
   ```powershell
   npm run seed
   ```
3. Start the production or dev server:
   ```powershell
   npm run build
   npm run start
   ```
4. Verify health at `http://localhost:3000/api/health` (`status: "ok"`, `database: "connected"`).

---

## 2. Seeded Demo Accounts (Configured via `.env.local`)

| Role | Organization | Username (default `.env.example`) | Password Env Var | Modules Enabled |
| --- | --- | --- | --- | --- |
| **Super Admin** | Platform | `superadmin` | `SEED_SUPER_ADMIN_PASSWORD` | Platform-wide Console |
| **Org Admin** | Ozorko Demo Restaurant | `demo.admin` | `SEED_DEMO_ADMIN_PASSWORD` | Full Suite (POS, Inventory, Customers, Credit, EMI, HR, Attendance, Payroll, Expenses, Finance, Reports, Tables, Digital Menu) |
| **Team Cashier** | Ozorko Demo Restaurant | `demo.cashier` | `SEED_DEMO_TEAM_PASSWORD` | Scoped POS, Drafts, Inventory Requests, My Expenses |
| **Retail Admin** | Metro Mart Express | `metro.admin` | `SEED_RETAIL_ADMIN_PASSWORD` | **POS + Inventory ONLY** (Finance, HR, Customers, Expenses, Reports, Tables disabled) |
| **Retail Cashier** | Metro Mart Express | `metro.cashier` | `SEED_DEMO_TEAM_PASSWORD` | POS, Shifts, Orders, Drafts only |
| **Inventory Clerk** | Metro Mart Express | `metro.inventory` | `SEED_DEMO_TEAM_PASSWORD` | Products (view), Stock Movements, Inventory Requests only |

---

## 3. Recommended 6-Minute Walkthrough Sequence

### Minute 0:00–0:45 — Public Landing Page & Access Request
1. Open `/` — highlight the Ozorko sea-green design, live workspace preview, and real business modules.
2. Click **Request Access** (`/request-access`) — show how B2B onboarding saves a request to MongoDB instead of unrestricted self-signup.

### Minute 0:45–1:45 — Super Admin & Modular SaaS Architecture
1. Sign in at `/login` as `superadmin`.
2. Show **Super Admin Overview** (`/super-admin`) — live organization counts, branch totals, module distribution, and pending access requests.
3. Open **Organizations → New Organization** (`/super-admin/organizations/new`) to show the 4-step wizard (Business → Admin Account → Module Selection → Branding).
4. Click **Open Workspace** on **Ozorko Demo Restaurant** (or sign in as `demo.admin`).

### Minute 1:45–2:30 — Dynamic Logo-Based Organization Branding & Global Search
1. Go to **Organization & Branding** (`/workspace/organization`).
2. Upload a business logo or adjust brand primary color and toggle Light/Dark mode — watch sidebar highlights, primary buttons, and charts adapt immediately while keeping readable surfaces.
3. Press **`Ctrl + K`** (or `Cmd + K`) to open Global Search and jump directly to a product or customer.

### Minute 2:30–3:45 — POS Shift, Checkout, Auto Inventory Deduction & Credit/EMI
1. Open **Shift Management** (`/workspace/shifts`) — show active branch shift & live cash reconciliation.
2. Open **POS Terminal** (`/workspace/pos`):
   - Click a variation product (e.g. *Chicken Pizza* → Medium) and add to cart.
   - Select an active discount, choose **Cash** (or **Credit** / **EMI** with a seeded customer like *Zainab Farooq*), and click **Pay Now**.
   - Show the instant 80mm thermal / A4 printable receipt modal.
3. Navigate to **Stock Movements** (`/workspace/inventory/movements`) to prove atomic stock deduction was logged automatically.

### Minute 3:45–4:45 — Expense Approval → Payment & Double-Entry Finance
1. Open **Expense Approvals** (`/workspace/expenses/approvals`) — approve a pending team claim (*Rider Fuel Reimbursement*), noting that approval creates a payable liability without marking it paid.
2. Open **Expense Payments** (`/workspace/expenses/payments`) — pay the approved expense.
3. Open **Finance & Ledger** (`/workspace/finance`):
   - Inspect the newly posted balanced **Journal Entry** (`Dr Expense / Cr AP`, then `Dr AP / Cr Cash/Bank`, plus `Dr Cash / Cr Sales Revenue` & `Dr COGS / Cr Inventory` from the POS sale!).
   - Click **Profit & Loss**, **Balance Sheet** (`Assets = Liabilities + Equity ✓`), and **Trial Balance** (`Debits = Credits ✓`).

### Minute 4:45–5:30 — Live Dashboard, Reports & Branded PDF/Excel Export
1. Open **Overview** (`/workspace`) — show live sales trends, Revenue vs. Expenses, low-stock alerts, and HR/Customer widgets.
2. Open **Reports & Analytics** (`/workspace/reports`) — filter by date preset (`Last 30 Days`), switch between Sales / Inventory / Financial tabs, and click **PDF Report** and **Excel / CSV** to demonstrate branded exports.

### Minute 5:30–6:15 — Strict Limited-Module Organization Isolation
1. Sign out and log in as `metro.admin` (**Metro Mart Express**).
2. Point out the sidebar: **only POS & Inventory modules appear** — Finance, HR, Customers, Expenses, Tables, and Reports are completely hidden.
3. Attempt to navigate directly to `/workspace/finance` or `/api/workspace/finance/journals` — server-side authorization enforces `403 MODULE_FORBIDDEN`, proving security is enforced on the backend.

---

## 4. Suggested Closing Talking Points
- **Single full-stack Next.js + MongoDB monolith** — zero bloated microservices, integer minor-unit monetary accuracy, idempotent double-entry accounting, and transaction-safe writes.
- **Honest engineering** — optional browser-local camera verification with AES-256-GCM templates and manual fallback (no faked AI APIs), internal payment recording (no faked payment gateways), and zero hardcoded chart data.

---

## 5. Common Troubleshooting
- **503 `ENV_NOT_CONFIGURED`:** Ensure `.env.local` exists with `MONGODB_URI` and `AUTH_SECRET` (min 32 chars) and restart Next.js.
- **Pay Now disabled in POS:** Open a branch shift first at `/workspace/shifts`.
- **Camera unavailable in Attendance Kiosk:** Browser camera APIs require `http://localhost` or `https://`. Use **Manual Punch** if testing over plain LAN HTTP.
