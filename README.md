# Lab on Call — Lahore Home-Visit Diagnostic Platform

Full-stack monorepo implementing the **Lab on Call** public booking site and admin operations portal, matching the Stitch UI design system and backed by **Render (Backend API)**, **Vercel (Next.js Frontend)**, and **Supabase (PostgreSQL 16 + Storage)**.

## Architecture

- **`packages/shared`**: Shared TypeScript domain logic, Zod validation schemas, Pakistani mobile normalization (`+923XXXXXXXXX`), booking status state machine (`BIZ-010`), PKR/date formatting, and RBAC permission checks.
- **`apps/api` (Deploy on Render)**: Express + TypeScript + Prisma + Supabase Storage API server.
  - Public endpoints (`/api/public/*`): Home bundle, catalog/search/suggest, Lahore areas, live slot availability, atomic advisory-locked booking creation (`pg_advisory_xact_lock`), prescription signed uploads, and booking status tracking.
  - Admin endpoints (`/api/admin/*`): Staff auth (scrypt + HMAC session cookie/bearer token + lockout), operations dashboard, bookings management + CSV export + collector assignment + status lifecycle + internal notes, catalog/bulk pricing, schedule/areas/date closures, content/settings, audit logs, and staff users.
- **`apps/web` (Deploy on Vercel)**: Next.js 15 App Router + React 19 + Tailwind CSS matching the Stitch UI design tokens (`#0E7490` Call Teal, `#C93E22` Coral CTA, `#0F2A3D` Navy Ink, `#F4F9FB` Snow, `#E6F4F7` Mist, Plus Jakarta Sans + Inter + Material Symbols Outlined).
- **`supabase/migrations/0001_init.sql`**: Full PostgreSQL 16 schema with `citext`, `pg_trgm`, `pgcrypto`, `updated_at` triggers, and append-only `audit_logs` trigger.

## Deployment Setup

### 1. Supabase (Database & Storage)
1. Create a Supabase project (recommended region: Singapore or Mumbai for low latency to Lahore).
2. Run `supabase/migrations/0001_init.sql` in the Supabase SQL Editor (or run `npx prisma db push` using `DIRECT_URL`).
3. Create two Storage buckets:
   - `laboncall-public` (public)
   - `laboncall-private` (private — for patient prescriptions & reports)
4. Copy your **Transaction Pooler** (`DATABASE_URL` with `?pgbouncer=true`) and **Session/Direct** (`DIRECT_URL`) connection strings, plus `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

### 2. Render (Backend API)
1. Connect this repo on Render (Blueprint via `render.yaml` or Web Service).
2. Build Command:
   ```bash
   npm install && npm run build --workspace=@laboncall/shared && npm run db:generate --workspace=@laboncall/api && npm run build --workspace=@laboncall/api
   ```
3. Start Command:
   ```bash
   npm run start --workspace=@laboncall/api
   ```
4. Set environment variables from `apps/api/.env.example` (including `CORS_ORIGIN="https://your-vercel-domain.vercel.app"`).
5. Run seed once via Render Shell:
   ```bash
   npm run db:seed --workspace=@laboncall/api
   ```

### 3. Vercel (Frontend Web)
1. Import this repo on Vercel and set **Root Directory** to `apps/web` (or keep root and let `apps/web/vercel.json` build `@laboncall/shared` + `@laboncall/web`).
2. Set `NEXT_PUBLIC_API_URL` to your Render backend URL (e.g. `https://laboncall-api.onrender.com`).
3. Set `NEXT_PUBLIC_SITE_URL` to your Vercel URL.

## Local Development

```bash
npm install
npm run build:shared
npm run db:generate
npm run db:seed
npm run dev:api   # terminal 1 -> http://localhost:4000
npm run dev:web   # terminal 2 -> http://localhost:3000
```
