# Ozorko — Judge Demo Walkthrough

This 3-minute walkthrough lets a judge evaluate Ozorko independently without creating an account or touching Super Admin credentials.

---

## Step 1: Understand the Platform (0:00 – 0:30)
1. Open the Landing Page at `/`.
2. Notice the positioning: **"One Platform. Every Business."** — a general multi-tenant modular SaaS platform rather than a single-industry POS.
3. Click **Explore Demo** to open `/demo`.

## Step 2: Compare Two Preconfigured Tenants (0:30 – 0:50)
On `/demo`, observe the two side-by-side organizations running on the exact same codebase and database:
- **Ozorko Demo Restaurant** — Full Business Suite (POS, Inventory, Tables, Digital Menu, Customers, Credit, Installments, Attendance, Expenses, Finance, Reports) in Ozorko **Sea Green** branding.
- **Metro Mart Express** — Modular Retail Configuration (**POS & Inventory Only**) in custom **Royal Blue** branding.

Click **Enter Restaurant Demo**.

## Step 3: Explore the Full-Suite Workspace & Guided Tour (0:50 – 2:10)
1. Review the **Workspace Overview** (`/workspace`): live metrics queried from MongoDB (sales, orders, active shift, inventory alerts, credit balances, attendance, and net profit).
2. Click **Guided Tour** in the top header to step through the 6-step product walkthrough (skip or close at any time).
3. Open **POS Terminal** (`/workspace/pos`):
   - Browse categories, search by SKU, click a variation product (e.g., Pizza) to choose a size, apply an eligible discount, and inspect Cash / Card / Credit / EMI payment flows.
4. Open **Inventory & Stock Movements** (`/workspace/inventory/products` and `/workspace/inventory/movements`):
   - Confirm per-branch stock quantities and the immutable movement audit trail.
5. Open **Customers & Credit / Installments** (`/workspace/customers/credit` and `/workspace/customers/installments`):
   - Inspect credit ledgers and multi-month installment schedules.
6. Open **Finance & Reports** (`/workspace/finance` and `/workspace/reports`):
   - Inspect the 19-account Chart of Accounts, balanced Double-Entry Journal Entries, Profit & Loss, Balance Sheet, and Branded PDF / Excel CSV exports.

## Step 4: Switch Tenants to Verify Modular Isolation (2:10 – 3:00)
1. In the top **Judge Demo Mode** bar, click **Switch to Retail Demo**.
2. Immediately observe four changes with zero stale state from the previous tenant:
   - **Branding**: Theme automatically shifts from Sea Green to **Metro Mart Express Royal Blue** with its own logo.
   - **Sidebar Navigation**: Only **Overview, POS/Operations, and Inventory** modules are visible — Customers, HR, Expenses, Finance, and Reports are absent.
   - **Data Isolation**: Products, orders, stock movements, and dashboard cards belong exclusively to Metro Mart Express.
   - **Direct URL Protection**: Manually navigate to `/workspace/finance` — Ozorko blocks access cleanly rather than leaking data or crashing.
3. Click **Guided Tour** again and notice the tour automatically adapts to show only the 4 steps relevant to Retail's enabled modules.
