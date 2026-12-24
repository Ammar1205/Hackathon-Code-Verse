# Ozorko — Architecture Overview

## Stack Summary
- **Framework**: Next.js 15 (App Router) — single modular monolith serving React 19 UI + REST Route Handlers (`src/app/api/**`)
- **Language & Styling**: TypeScript 5.8 (strict), Tailwind CSS v4 with CSS custom properties for Light/Dark and dynamic tenant branding
- **Database**: MongoDB + Mongoose 8 (cached serverless connection in `src/lib/db.ts`, indexed by `organizationId` and `branchId`)
- **Auth & Validation**: `jose` signed HTTP-only JWT cookies, `bcryptjs` password hashing, `zod` request validation
- **Visualization & Storage**: `recharts` analytics charts; Vercel-compatible persistent image storage in MongoDB (`src/lib/storage.ts`, no ephemeral disk writes)

## Multi-Tenant Isolation & Modular Access
Every tenant-owned collection carries `organizationId` (and `branchId` where applicable). Every protected API handler and server component resolves context exclusively from the signed session cookie via `src/lib/tenant-context.ts`:

1. **Session Verification**: Validates JWT signature, active user status, and active organization status.
2. **Tenant Scoping**: Organization Admins and Team Members are strictly locked to their session's `organizationId`; client-supplied org IDs are ignored.
3. **Module Gate (`src/config/modules.ts`)**: Computes `effectiveModules = orgEnabledModules ∩ userAssignedModules` (with Organization Admins receiving all org-enabled modules plus core administration). Disabled modules are hidden in the sidebar, blocked via direct URL guard in `WorkspaceShell`, and rejected with `403 MODULE_DISABLED` on API routes.
4. **Branch Scoping**: Team Members restricted to assigned branches cannot query or mutate records belonging to unassigned branches.

## System & Business Flow Architecture

```mermaid
flowchart TB
  subgraph Client["Next.js App Router UI (Light/Dark + Dynamic Org Branding)"]
    LP["Landing (/), Demo (/demo), QR Menu (/menu/[slug])"]
    SA["Super Admin Console (/super-admin)"]
    WS["Tenant Workspace (/workspace/*)"]
  end

  subgraph Guard["Server Security & Tenant Layer"]
    AUTH["JWT Session + Role Guard (jose / bcryptjs)"]
    MOD["Module Registry + Branch Scope Guard"]
  end

  subgraph Services["Domain Services (src/services/*)"]
    POS["POS, Shifts, Drafts, Refunds"]
    INV["Inventory, Variations, Movements, Vendors"]
    CRM["Customers, Credit Ledger, EMI Plans"]
    HR["Employees, Attendance, Payroll, Expenses"]
    FIN["Double-Entry Accounting Engine & Reports"]
  end

  subgraph DB["MongoDB (Mongoose — Tenant-Indexed Collections)"]
    CORE["Organizations, Branches, Users, Branding, AuditLogs"]
    OPS["Orders, Shifts, Products, StockMovements, Purchases"]
    LEDGER["Customers, CreditLedger, InstallmentPlans, FinancialEvents, JournalEntries"]
  end

  Client --> AUTH --> MOD --> Services --> DB
```

## Connected POS Transaction Pipeline

```mermaid
flowchart LR
  Sale["POS Checkout (Shift + Idempotency Validated)"] --> Stock["Atomic Branch Stock Deduction + StockMovement"]
  Sale --> Rec["Customer Credit Ledger or EMI Schedule (if Credit/EMI)"]
  Sale --> FinEvent["FinancialEvent Emitted"]
  FinEvent -->|"If Finance Module Enabled"| Journal["Balanced Double-Entry Journal (Revenue + COGS)"]
  Stock --> Dash["Live Dashboard & Centralized Reports"]
  Rec --> Dash
  Journal --> Dash
```

Because operational services emit `FinancialEvent` records without hard-requiring the Finance module, an organization running only **POS + Inventory** works seamlessly without errors—and if it enables **Finance** later, historical events can be reconciled cleanly via the idempotent reconciliation service.
