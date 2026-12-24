# Ozorko — 5-Minute Live Hackathon Presentation Script

**Core Message:** *"One platform, multiple businesses, different modules, independent data, and role-based access."*

---

## Pre-Flight Check (2 Minutes Before Stage)

1. Confirm `.env.local` has `MONGODB_URI`, `AUTH_SECRET`, and `SEED_*` set.
2. Run a clean demo reset + seed if needed:
   ```powershell
   $env:CONFIRM_DEMO_RESET="YES"; npm run reset:demo
   npm run seed
   npm run start
   ```
3. Verify `http://localhost:3000/api/health` returns `"status": "ok", "database": "connected"`.
4. Open one browser window on `http://localhost:3000` (and keep a second incognito window ready for quick account switching if desired).

---

## Timed 5-Minute Script

### `0:00 – 0:30` | Introduce Ozorko & The Problem
- **Screen:** Public Landing Page (`/`)
- **Action:** Scroll briefly over the hero ("One platform. Every business operation."), connected modules preview, and click **Sign in to workspace**.
- **Speaking Script:**
  > "Small and mid-sized businesses—restaurants, retail stores, wholesalers, and installment dealers—usually juggle 5 disconnected tools for POS, inventory, customer credit, payroll, and accounting. We built **Ozorko**: one modular, multi-tenant SaaS platform where every business gets only the modules it needs, with strict data isolation and its own dynamic branding."

### `0:30 – 1:15` | Super Admin & Modular Organization Management
- **Account:** Sign in as `superadmin` (`SEED_SUPER_ADMIN_PASSWORD`)
- **Action:**
  1. Show **Super Admin Overview** (`/super-admin`) — active orgs, total branches, users, and pending B2B access requests.
  2. Click **Organizations → New Organization** (`/super-admin/organizations/new`) — show the 4-step wizard (Business Details → Admin Account → Module Selection → Branding).
  3. Return to **Organizations** (`/super-admin/organizations`) and click **Open Workspace** on **Ozorko Demo Restaurant**.
- **Expected Result:** Super Admin enters **Ozorko Demo Restaurant** with the top switcher bar active.
- **Speaking Script:**
  > "As Super Admin, we onboard organizations with a 4-step wizard and toggle exact module subscriptions per tenant—so a restaurant gets Tables and QR Menus, while a retail store gets only POS and Inventory."

### `1:15 – 2:00` | Dynamic Branding & Admin Dashboard
- **Account:** Switch to `demo.admin` (`SEED_DEMO_ADMIN_PASSWORD`) or continue in **Ozorko Demo Restaurant**.
- **Action:**
  1. Open **Organization & Branding** (`/workspace/organization`) — show logo color extraction, primary palette preview, and toggle Dark/Light mode.
  2. Return to **Overview** (`/workspace`) — point out real MongoDB KPIs (Today's Sales, Active Shift, Low Stock Alerts, Net Profit, Revenue vs. Expenses chart).
  3. Press **`Ctrl + K`** to show instant Global Search across authorized records.
- **Speaking Script:**
  > "Every tenant uploads its own logo, Ozorko extracts brand colors into accessible light and dark themes, and the dashboard dynamically renders only widgets backed by real database queries."

### `2:00 – 3:00` | POS Shift & Real Sale Checkout
- **Action:**
  1. Open **Shift Management** (`/workspace/shifts`) — show active branch shift (or open one with opening cash).
  2. Open **POS Terminal** (`/workspace/pos`):
     - Click *Chicken Pizza* → pick **Medium** variation → Add to cart.
     - Click *Zinger Burger* → Add to cart.
     - Apply an active discount, select **Cash**, enter cash received, and click **Pay Now**.
  3. Preview the 80mm thermal / A4 receipt modal.
- **Expected Result:** Order finalized atomically with unique order number, receipt rendered, shift running sales incremented.
- **Speaking Script:**
  > "Checkout is guarded by an active branch shift, server-side integer minor-unit pricing, and idempotency keys so double-clicks never duplicate bills. Let's ring up a variation item, apply a discount, and print the thermal receipt."

### `3:00 – 3:30` | Automatic Inventory Deduction
- **Action:** Open **Stock Movements** (`/workspace/inventory/movements`).
- **Expected Result:** Top rows show `SALE_DEDUCTION` entries for *Chicken Pizza (Medium)* and *Zinger Burger* with exact previous → new quantities and order reference.
- **Speaking Script:**
  > "Without touching inventory manually, our sale atomically deducted branch stock and wrote an immutable stock movement audit trail."

### `3:30 – 4:00` | Customer Credit & Installments
- **Action:**
  1. Open **Customer Credit** (`/workspace/customers/credit`) — show *Zainab Farooq* & *Hamza Siddiqui* balances and click **Record Repayment** (e.g., PKR 2,000 cash).
  2. Open **Installments** (`/workspace/customers/installments`) — click **Schedule** on `EMI-DEMO-0001` to show exact zero-interest installment schedule & paid/remaining statuses.
- **Expected Result:** Customer receivable drops immediately, immutable credit ledger entry & receipt generated without inflating sales revenue.
- **Speaking Script:**
  > "For credit and EMI businesses, Ozorko enforces credit limits on the backend, tracks installment schedules with exact rounding, and records repayments as receivable collections—never double-counting them as new revenue."

### `4:00 – 4:30` | Double-Entry Finance & Branded Reports
- **Action:**
  1. Open **Finance & Ledger** (`/workspace/finance`) — show the automatic balanced journal entries just posted from our POS sale (`Dr Cash / Cr Sales Revenue` + `Dr COGS / Cr Inventory`) and credit repayment (`Dr Cash / Cr Accounts Receivable`).
  2. Click **Balance Sheet** (`Assets = Liabilities + Equity ✓`) and **Profit & Loss**.
  3. Open **Reports & Analytics** (`/workspace/reports`) — click **PDF Report** or **Excel / CSV** to demonstrate organization-branded exports.
- **Speaking Script:**
  > "Every operational action flows into a real double-entry accounting engine—producing a live Profit & Loss, self-balancing Balance Sheet, Trial Balance, and branded PDF/Excel reports."

### `4:30 – 5:00` | Switch to Limited-Module Retail Organization
- **Account:** Sign out → Sign in as `metro.admin` (`SEED_RETAIL_ADMIN_PASSWORD`) for **Metro Mart Express**.
- **Action:**
  1. Point out the sidebar: **only POS & Inventory modules appear** (no Finance, HR, Customers, Expenses, Tables, or Reports).
  2. Type `/workspace/finance` directly in the URL bar.
- **Expected Result:** Direct URL guard blocks access cleanly (*"Finance & Ledger is not available"*), proving both UI and backend enforce strict multi-tenant & module isolation.
- **Speaking Script:**
  > "Finally, when we log into Metro Mart Express—subscribed only to POS and Inventory—Finance, HR, and Restaurant modules completely disappear, and even direct URL navigation is blocked. One platform, multiple businesses, independent data, and true modular SaaS control. Thank you!"

---

## Backup Plan (If Wi-Fi / External Services Fail During Presentation)
- **No Internet / Offline Demo:** Run locally against a local MongoDB replica set (`MONGODB_URI=mongodb://127.0.0.1:27017/ozorko?replicaSet=rs0`) or local standalone `mongod` (`runWithOptionalTransaction` automatically falls back safely on standalone local MongoDB). All UI icons, charts, receipts, CSV/PDF exports, and local face verification run 100% locally with zero external API calls.
- **No Webcam / Plain HTTP LAN:** Use **Manual Punch** in `/workspace/hr/attendance` — the Attendance Kiosk transparently offers manual fallback when camera permissions or hardware are unavailable.
- **Quick Reset Between Judges:** Run `$env:CONFIRM_DEMO_RESET="YES"; npm run reset:demo; npm run seed` (takes ~3 seconds and only touches demo orgs).
