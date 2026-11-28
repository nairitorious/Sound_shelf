# Soundshelf

Digital music store prototype where listeners discover, preview (30-second MP3 clips), purchase (tracks and albums), and download MP3 masters, while admins manage catalog releases and review sales metrics.

## Prerequisites

- **Node.js 20 LTS** and **npm 10**
- **Docker** and **Docker Compose** (for PostgreSQL 16 and MinIO-compatible S3 object storage)

## Quick Start

1. Copy the example environment file to `server/.env`:
   ```bash
   cp .env.example server/.env
   ```
   *(PowerShell: `Copy-Item .env.example server\.env`)*

2. Install dependencies across workspaces:
   ```bash
   npm install
   ```

3. Start PostgreSQL and object storage containers:
   ```bash
   npm run infra:up
   ```

4. Apply database migrations:
   ```bash
   npm run db:migrate
   ```

5. Seed the catalog (12 artists, 25 albums, 200 tracks with SVG covers, 40 s private masters, 30 s public previews, and 2 demo accounts):
   ```bash
   npm run db:seed
   ```

6. Start the API (`http://localhost:4000`) and web app (`http://localhost:5173`):
   ```bash
   npm run dev
   ```

## Features

- **Accounts & Security:** Email/password signup & login with HTTP-only JWT cookies, rate limiting, Helmet headers, CORS restricted to `WEB_ORIGIN`, and server/client role guards (`USER` / `ADMIN`).
- **Catalog, Search & Previews:** Browse featured albums, new releases, genres, and artist pages (`/artist/:id`); debounced search with ranking; persistent bottom audio preview player across routes.
- **Shopping, Checkout & Orders:** Guest `localStorage` cart with automatic server merge on login, slide-over cart drawer, DB-authoritative pricing, idempotent payment verification, order history (`/orders`), and printable receipts (`/orders/:id`).
- **Library & Wishlist:** Owned tracks grouped by album (`/library`) with presigned S3 master downloads (5 downloads per track, `"<Artist> - <Title>.mp3"` attachment) and optimistic wishlist toggles (`/wishlist`).
- **Admin Panel:** Album/artist CRUD, presigned direct-to-S3 cover and MP3 master uploads, synchronous `ffmpeg-static` preview generation (`/admin/albums*`), and 30-day sales dashboard (`/admin`).

## Payment Modes

- **Mock provider (default):** `PAYMENT_PROVIDER=mock` enables the built-in test checkout panel with **Pay (test)** and **Simulate failed payment** actions.
- **Razorpay test mode (optional):**
  1. Set `PAYMENT_PROVIDER=razorpay` in `server/.env`.
  2. Fill `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
  3. Webhook deliveries are verified with HMAC-SHA256 at `POST /api/v1/webhooks/razorpay` (mounted only when `PAYMENT_PROVIDER=razorpay`).

## Demo Accounts

- **Listener (`USER`):** `demo@soundshelf.test` / `Demo@12345`
- **Admin (`ADMIN`):** `admin@soundshelf.test` / `Admin@12345`

## Running Tests & Builds

1. Create `server/.env.test` (copy `.env.example`, set `NODE_ENV=test` and `DATABASE_URL=postgresql://musicstore:musicstore@localhost:5432/musicstore_test?schema=public`).
2. Run unit/integration tests and TypeScript/Vite builds:
   ```bash
   npm run test
   npm run build
   ```
3. Run Playwright end-to-end tests (first time install Chromium via `npx playwright install chromium`):
   ```bash
   npx playwright test
   ```

## Troubleshooting

- **Database connection fails during migrate/test:** Run `npm run infra:up` and confirm `db` is healthy with `docker compose ps`.
- **Auth cookies missing in dev:** Always open `http://localhost:5173` (not `127.0.0.1` or `http://localhost:4000` directly) so `/api` requests flow through the Vite same-origin proxy.
- **Presigned upload/download signature errors:** Ensure `S3_ENDPOINT=http://localhost:9000` matches the host used by the browser and that `PUT` uploads send the exact signed `Content-Type`.
- **Buckets missing:** Re-run `docker compose up minio-init`.

## Ports & Structure

- Web: `http://localhost:5173` · API: `http://localhost:4000` · PostgreSQL: `5432` · S3 API: `9000` · S3 Console: `9001`

```text
soundshelf/
├─ package.json            # npm workspaces root ("server", "web")
├─ playwright.config.ts    # root re-export of e2e/playwright.config.ts
├─ docker-compose.yml      # PostgreSQL 16, S3 storage, bucket init
├─ .env.example            # template for server/.env
├─ DECISIONS.md            # implementation choices
├─ DEMO.md                 # 5-minute demo walkthrough
├─ server/                 # Express + TypeScript + Prisma API
├─ web/                    # React + Vite + Tailwind + Zustand + TanStack Query
└─ e2e/                    # Playwright Chromium end-to-end specs
```
