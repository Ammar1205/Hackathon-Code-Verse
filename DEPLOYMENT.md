# Ozorko — Production Deployment Guide

This guide covers deploying **Ozorko** (Next.js 15 App Router full-stack monolith + MongoDB Atlas) cleanly to Vercel, Railway, Render, or a self-hosted Node.js server.

---

## 1. Database Requirements (MongoDB Atlas / Replica Set)

Ozorko uses **MongoDB multi-document ACID transactions** (`src/lib/transactions.ts`) for:
- POS order finalization (stock deduction + order creation + credit/EMI ledger + shift totals + financial events + journal posting)
- Purchase receipt confirmation & inventory request fulfillment
- Order refunds & stock returns
- Salary, expense, credit, installment, and vendor payment postings
- Journal reversals and opening balances

**Recommended Production Setup:**
- Provision a **MongoDB Atlas** cluster (M0 Free Tier or higher — all Atlas clusters run as replica sets and natively support multi-document transactions).
- Whitelist deployment egress IPs (or configure VPC peering / Private Endpoint on paid tiers).
- Create a dedicated database user with `readWrite` permissions on the `ozorko` database.
- Enable TLS (`mongodb+srv://...` enables TLS automatically).

---

## 2. Required Environment Variables

Configure these in your hosting provider's secret manager (never commit `.env.local` to Git):

| Variable | Required | Description |
| --- | --- | --- |
| `MONGODB_URI` | **Yes** | MongoDB Atlas SRV connection string (`mongodb+srv://...`) |
| `AUTH_SECRET` | **Yes** | Cryptographically random string (≥ 32 characters) for JWT signing |
| `NEXT_PUBLIC_APP_URL` | **Yes** | Canonical HTTPS URL (e.g. `https://app.ozorko.com`) |
| `BIOMETRIC_ENCRYPTION_KEY` | Recommended | Dedicated 32+ char key for AES-256-GCM biometric template encryption (falls back to `AUTH_SECRET` if omitted) |
| `NODE_ENV` | Auto | Set to `production` by hosting platforms (`npm run seed` refuses to run when `NODE_ENV=production`) |

---

## 3. Deploying to Vercel (Recommended)

1. Push the repository to GitHub/GitLab/Bitbucket.
2. Import the repository in Vercel (**Framework Preset:** Next.js).
3. Add the environment variables above under **Project Settings → Environment Variables**.
4. Build settings:
   - **Build Command:** `npm run build`
   - **Install Command:** `npm install`
   - **Node.js Version:** `20.x` or `22.x` / `24.x`
5. Deploy and verify `GET https://your-domain/api/health` returns HTTP `200` with `"database": "connected"`.

---

## 4. Self-Hosted / Docker / VPS Deployment

```bash
npm ci
npm run build
NODE_ENV=production PORT=3000 npm run start
```

Put Nginx or Caddy in front with HTTPS enabled (required for camera access in the Attendance Kiosk on non-localhost domains).

---

## 5. File & Image Storage Notes

Organization logos, product thumbnails, employee profile photos, and expense receipts are validated server-side (`src/lib/storage.ts`) and persisted as size-capped base64 data URLs or external HTTPS URLs in MongoDB — **zero dependency on ephemeral local server disk storage**, making the app immediately compatible with serverless platforms like Vercel. For very high-volume production tenants, swap `src/lib/storage.ts` to upload to S3/R2/GCS while keeping the same URL field contract.

---

## 6. Post-Deployment Verification Checklist

- [ ] `GET /api/health` returns `200 OK` with `database: "connected"`.
- [ ] HTTPS is active (secure HTTP-only session cookies + Attendance Kiosk camera permission).
- [ ] Super Admin account created via controlled onboarding script (never leave demo passwords in production).
- [ ] Organization isolation tested across two separate organizations.
- [ ] MongoDB automated backups enabled in Atlas.
