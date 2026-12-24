# Ozorko — Multi-Tenant Business Management SaaS Platform

**One platform. Every business operation.**

Ozorko is a full-stack, multi-tenant business management platform for restaurants, retail stores, wholesalers and installment-based businesses. It brings POS, inventory, customer management, HR, payroll, accounting and analytics into a centralized workspace with multi-branch support, configurable modules, dynamic branding and organization-level data isolation.

## Project Overview

Businesses often rely on disconnected tools for sales, stock, employees and finances. Ozorko addresses this fragmentation through an integrated, modular platform that adapts to different business types and operational requirements.

## Key Features

- **Multi-Tenant Architecture:** Isolated organization workspaces, multi-branch management and configurable module entitlements.
- **POS & QR Ordering:** Checkout, table management, digital menus, discounts, order drafts and printable receipts.
- **Inventory & Vendors:** Branch-level stock, product variations, stock movements, purchase receipts and approval workflows.
- **Customers & Installments:** Customer profiles, credit limits, receivables, installment schedules and payment tracking.
- **HR & Payroll:** Employee management, attendance, optional camera-assisted face verification, leave, overtime and salary processing.
- **Finance & Accounting:** Double-entry accounting, automated journal entries, expense management and financial statements.
- **Analytics & Reports:** Live dashboards, centralized reporting and organization-branded exports.
- **Super Admin Console:** Organization onboarding, access requests, module entitlements and platform administration.

## Technology Stack

| Component | Technology |
|---|---|
| Framework | Next.js 15, React 19, TypeScript |
| Database | MongoDB, Mongoose |
| Styling | Tailwind CSS v4 |
| Authentication | bcryptjs, jose, HTTP-only JWT cookies |
| Validation & Forms | Zod, React Hook Form |
| Visualization | Recharts |
| UI & QR | Lucide React, Sonner, qrcode |

## Project Screenshots

### Landing Page

![Landing Page](./screenshots/landing-page.png)

### Login & Authentication

![Login](./screenshots/login.png)

### Super Admin Console

![Super Admin Console](./screenshots/super-admin.png)

### Business Operations Dashboard

![Business Dashboard](./screenshots/dashboard.png)

### Point of Sale (POS)

![POS Terminal](./screenshots/pos.png)

### Inventory & Product Management

![Inventory](./screenshots/inventory.png)

### Digital Menu & QR Ordering

![Digital Menu](./screenshots/digital-menu.png)

### Customer & Installment Management

![Customer Management](./screenshots/customers.png)

### HR, Attendance & Payroll

![HR Management](./screenshots/hr.png)

### Finance & Reports

![Financial Reports](./screenshots/finance.png)

### Organization Branding Studio

![Branding Studio](./screenshots/branding.png)

## Reviewer Access & Demo Credentials

**Application URL:** [Add deployed application URL]

**Login:** `[Application URL]/login`

The following seeded accounts are provided for controlled hackathon evaluation.

### Super Admin — Platform Administration

| Field | Credentials |
|---|---|
| Username | `superadmin` |
| Email | `superadmin@ozorko.com` |
| Password | `ChangeMeSuper123!` |

Access platform administration, organization management, access requests and module entitlements.

### Demo Restaurant — Organization Admin

| Field | Credentials |
|---|---|
| Username | `demo.admin` |
| Email | `admin@ozorko-demo.com` |
| Password | `ChangeMeAdmin123!` |

Explore the restaurant workspace, including POS, inventory, customers, HR, payroll, finance and reports.

### Demo Restaurant — Team Member

| Field | Credentials |
|---|---|
| Username | `demo.cashier` |
| Email | `cashier@ozorko-demo.com` |
| Password | `ChangeMeTeam123!` |

Evaluate restricted staff-level operational access.

### Metro Mart Express — Retail Admin

| Field | Credentials |
|---|---|
| Username | `metro.admin` |
| Email | `admin@metromart.demo` |
| Password | `ChangeMeMetro123!` |

Explore a separate retail workspace configured with POS and Inventory modules only.

> **Demo access only:** These credentials are for the controlled hackathon demo environment. Do not use them in production or reuse them for other accounts.

## Recommended Evaluation Flow

1. Log in as **Super Admin** to review organization management and module entitlements.
2. Log in as **Demo Restaurant Admin** to explore the dashboard, POS, inventory, HR and finance.
3. Open the restaurant's public menu at `/menu/ozorko-demo-restaurant` and submit a guest order for staff review.
4. Log in as **Team Member** to evaluate restricted operational access.
5. Log in as **Metro Mart Express Admin** to compare module configuration and organization isolation.

## Local Setup

### Prerequisites

- Node.js and npm
- MongoDB Atlas or a local MongoDB instance

### Installation

```bash
npm install
```

Copy `.env.example` to `.env.local` (PowerShell):

```powershell
Copy-Item .env.example .env.local
```

Configure the environment variables:

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB connection string |
| `AUTH_SECRET` | Random authentication secret, at least 32 characters in production |
| `NEXT_PUBLIC_APP_URL` | Application URL, e.g. `http://localhost:3000` |
| `BIOMETRIC_ENCRYPTION_KEY` | Optional dedicated biometric encryption secret |
| `SEED_*` | Demo account credentials used by the seed command |

```bash
npm run seed
npm run dev
```

Open `http://localhost:3000`.

### Verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run start
```

### Demo Reset (Development Only)

```powershell
$env:CONFIRM_DEMO_RESET="YES"; npm run reset:demo; npm run seed
```

## Deployment Notes

Use MongoDB Atlas or a replica set for multi-document transactions. Standalone local MongoDB uses a conditional-update fallback for local testing. Configure unique secrets and non-demo credentials for production.

## Documentation

- [Hackathon Submission](./HACKATHON_SUBMISSION.md)
- [Architecture](./ARCHITECTURE.md)
- [Pitch Script](./PITCH_SCRIPT.md)
- [Demo Guide](./DEMO_GUIDE.md)
- [Demo Script](./DEMO_SCRIPT.md)
- [QA Report](./QA_REPORT.md)
- [Release Report](./RELEASE_REPORT.md)
- [Deployment Guide](./DEPLOYMENT.md)

---

**Ozorko — One platform. Every business operation.**
