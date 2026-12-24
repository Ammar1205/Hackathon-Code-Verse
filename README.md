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

<img width="2268" height="1248" alt="image" src="https://github.com/user-attachments/assets/22904c16-39f5-4809-bf07-7fc12c5ae525" />
<img width="2656" height="1270" alt="image" src="https://github.com/user-attachments/assets/251893ab-33c6-44fe-9654-d0a3b8a26f2e" />


### Login & Authentication

<img width="3031" height="1209" alt="image" src="https://github.com/user-attachments/assets/8b7d8c22-85e1-45ed-9aa3-e90a89793be4" />

### Super Admin Console
<img width="3437" height="1259" alt="image" src="https://github.com/user-attachments/assets/2258a60d-f8f1-4bcf-9378-b00fd9acda41" />

### Point of Sale (POS)
<img width="3384" height="1290" alt="image" src="https://github.com/user-attachments/assets/81f8bfdf-dbb3-4810-94f4-a05d8e5b874b" />

### Inventory & Product Management

<img width="3432" height="1276" alt="image" src="https://github.com/user-attachments/assets/73d56e5a-a032-4605-80c8-69d1a407afa4" />
<img width="3420" height="1264" alt="image" src="https://github.com/user-attachments/assets/e10d27aa-2704-4fd5-b294-76c9d9cf1fed" />

### Digital Menu & QR Ordering
<img width="3431" height="1269" alt="image" src="https://github.com/user-attachments/assets/330e4e3d-d1cb-4619-b183-9b46a7711ab9" />

### HR, Attendance & Payroll

<img width="3434" height="1290" alt="image" src="https://github.com/user-attachments/assets/6d4a5090-f4cc-4693-80e3-cfd3d0235057" />

### Finance & Reports
<img width="3426" height="1285" alt="image" src="https://github.com/user-attachments/assets/36b1ec2b-4fdc-4c09-b7c8-9a20d67a3454" />

### Organization Branding Studio
<img width="3417" height="1284" alt="image" src="https://github.com/user-attachments/assets/66958a8d-bf20-4a33-a43d-2ab24ff4aed7" />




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

---

<p align="center">
  Made with ❤️ by <strong>Ammar Asim</strong> and <strong>Khawaja Abdul Moiz</strong>
</p>

**Ozorko — One platform. Every business operation.**
