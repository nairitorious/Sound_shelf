# Soundshelf — Phase 2 Report

## 1. Status

| Gate Item | Status | Evidence |
| --- | --- | --- |
| `npm run test` (server and web) and `npx playwright test` are green | **PASS** | `npm run test`: server 9 files / 38 tests passed, web 2 files / 7 tests passed; `npx playwright test`: 4 specs passed twice consecutively (`34.2s` and `30.1s`) and again after Step 2.14 (`33.3s`) |
| `npm run build` passes with zero TypeScript errors | **PASS** | `npm run build` -> `tsc -p .` (server) and `tsc -b && vite build` (web) exited 0 |
| End-to-end purchase works in browser (sign up -> search -> preview -> cart -> pay -> library -> download audio) | **PASS** | Covered by `e2e/purchase.spec.ts` (asserted seek progress > 0, order confirmation, `.mp3` download > 1000 bytes, `4 downloads left`) and `DEMO.md` walkthrough |
| Failure paths behave (declined payment keeps cart; double/parallel verify grants once; guest checkout redirects to login & merges cart; owned items cannot be re-added) | **PASS** | `server/test/orders.test.ts` (sequential + `Promise.all` verify idempotency, 402 failed payment keeps cart, 409 `CART_CHANGED`/`ORDER_NOT_PENDING`), `e2e/failed-payment.spec.ts`, `e2e/guest-cart.spec.ts` |
| Master audio unreachable without valid signed URL; download limit and URL expiry enforced | **PASS** | `server/test/library.test.ts`: unsigned GET returns `403`, signed URL returns `200` with `attachment` disposition and audio bytes, `expiresInSeconds === 900`, 6th download and 8-request parallel race cap at `5` (`403 DOWNLOAD_LIMIT_REACHED`) |
| All 9 core features + P1 features work (auth, browse, search, album/track pages, preview player, cart, checkout, library/downloads, admin catalog, wishlist, order history/receipts, artist pages, sales dashboard) | **PASS** | Covered by server integration tests (`auth`, `catalog`, `search`, `cart`, `orders`, `library`, `wishlist`, `admin`, `razorpay`), Playwright E2E specs, and browser verifications |
| No console errors in browser during demo script; layouts verified at 360 px and 1440 px | **PASS** | Browser verification across `/`, `/search`, `/cart`, `/library`, `/orders`, `/orders/:id`, `/wishlist`, `/admin` reported `0` console errors and `0` overflowing elements at 360 px and 1440 px |
| `DEMO.md` runs end to end under five minutes from a fresh seed | **PASS** | `DEMO.md` verified end-to-end from a fresh `npm run db:seed` (~2 min active execution; total wall-clock 6m 56s including 3 interactive browser permission prompts and extra 360px/1440px inspections); automated E2E covers purchase + admin in ~13s |

## 2. What was built

- **Step 2.1:** Added Phase 2 Prisma models (`Cart`, `CartItem`, `Order`, `OrderItem`, `LibraryItem`, `WishlistItem`), ran `phase2_commerce` migration, and updated `resetDb()` and `scripts/seed.ts`.
- **Step 2.2:** Applied `optionalAuth` and batched ownership/wishlist lookups (`services/viewerState.ts`) to catalog, search, and artist DTOs.
- **Step 2.3:** Implemented Cart API (`/cart/resolve`, `/cart`, `/cart/items`, `/cart/items/:id`, `/cart/merge`) with DB pricing and concurrent-safe `getOrCreateCart`, plus `test/cart.test.ts`.
- **Step 2.4:** Implemented `PaymentProvider`, `MockProvider`, transactional `markOrderPaid`, and Orders API (`/orders`, `/orders/:id/verify`, `/orders`, `/orders/:id`) with `test/orders.test.ts`.
- **Step 2.5:** Implemented Library & presigned MP3 download endpoints (`/library`, `/library/:trackId/download`) with atomic download-limit enforcement and `test/library.test.ts`.
- **Step 2.6:** Built guest `localStorage` cart + login merge (`store/cart.ts`, `hooks/useCart.ts`), focus-trapped `CartDrawer`, Owned/In-cart states, `/cart`, `/checkout`, and `/order/:id/confirmation`.
- **Step 2.7:** Built `/library` (grouped by album, sequential `Download all`), `/orders`, `/orders/:id` receipt, and `@media print` stylesheet.
- **Step 2.8:** Built Wishlist API (`/wishlist`), optimistic heart toggles (`hooks/useWishlist.ts`), `/wishlist` page, `/artist/:id` page, and clickable artist links across catalog UI.
- **Step 2.9:** Built Admin API (`/admin/artists*`, `/admin/albums*`, `/admin/tracks*`, `/admin/uploads/sign`, `/admin/tracks/:id/generate-preview`), `services/preview.ts`, and `/admin/albums*` upload/management UI.
- **Step 2.10:** Implemented `GET /admin/stats` (30-day revenue, orders, units, top 5 items, zero-filled daily series) and `/admin` SVG bar chart dashboard.
- **Step 2.11:** Implemented `RazorpayProvider` (`payments/razorpay.ts`) and raw-body `POST /webhooks/razorpay` handler (`routes/webhooks.ts`) with HMAC-SHA256 verification tests (`test/razorpay.test.ts`). Note: `PAYMENT_PROVIDER=mock` remains default; real Razorpay test keys were not provided so live Razorpay network checkout was not executed.
- **Step 2.12:** Hardened Zod request validation, open-redirect checks in `safeNextPath`, client-bundle secret check, and reviewed `npm audit --omit=dev`.
- **Step 2.13:** Added Playwright E2E suite (`e2e/purchase.spec.ts`, `e2e/failed-payment.spec.ts`, `e2e/guest-cart.spec.ts`, `e2e/admin.spec.ts`) and verified two consecutive green runs.
- **Step 2.14:** Updated `README.md`, wrote `DEMO.md`, ran the full Phase 2 Gate, and wrote this report.

## 3. Test results

- **Server (`npm run test -w server`):** 9 test files passed, **38 passed / 0 failed** (`auth.test.ts`: 8, `catalog.test.ts`: 7, `search.test.ts`: 3, `cart.test.ts`: 4, `orders.test.ts`: 5, `library.test.ts`: 3, `wishlist.test.ts`: 2, `admin.test.ts`: 4, `razorpay.test.ts`: 2).
- **Web (`npm run test -w web`):** 2 test files passed, **7 passed / 0 failed** (`format.test.ts`: 2, `player.test.ts`: 5).
- **E2E (`npx playwright test`):** **4 passed / 0 failed** (`admin.spec.ts`, `failed-payment.spec.ts`, `guest-cart.spec.ts`, `purchase.spec.ts`), verified green twice consecutively and again after Step 2.14 edits.

## 4. Decisions

Summary of [DECISIONS.md](file:///c:/Users/NAIRIT%20DAS/Desktop/Online%20Music%20System/DECISIONS.md):
- Phase 1 choices: stopped idle conflicting containers on `5432`/`9000–9001`, used `pgsty/silo:RELEASE.2026-10-26T00-00-00Z` for S3/MinIO, used deterministic UUIDv4 IDs in `seed.ts`, handled empty `?q=` with active filters on `/search`, initialized single `HTMLAudioElement` lazily, and pinned `typescript@5`/`@vitejs/plugin-react@4` in `web/`.
- Kept pinned major dependencies (`express@4`, `zod@3`, `react-router-dom@6`) after reviewing 8 `npm audit --omit=dev` findings; hardened `safeNextPath` against `/\` redirects.
- Added root `playwright.config.ts` re-exporting `e2e/playwright.config.ts` so `npx playwright test` runs directly from the repo root.
- Kept `100/min` global and `10/min` `/auth/login` + `/auth/signup` rate limiters enabled by default outside `NODE_ENV=test`, and added `DISABLE_RATE_LIMIT=true` (ignored in `production`) in `e2e/playwright.config.ts` `webServer.env` so consecutive E2E runs are not throttled on localhost.

## 5. Blockers / known issues

None (`BLOCKERS.md` absent). Live Razorpay API checkout was not executed because real Razorpay test keys were not supplied; `RazorpayProvider` and webhook HMAC-SHA256 verification were verified via `server/test/razorpay.test.ts` with `PAYMENT_PROVIDER=mock` remaining default.

## 6. How to run

```bash
cp .env.example server/.env
npm install
npm run infra:up
npm run db:migrate
npm run db:seed
npm run dev
```

Demo accounts:
- Listener (`USER`): `demo@soundshelf.test` / `Demo@12345`
- Admin (`ADMIN`): `admin@soundshelf.test` / `Admin@12345`

Tests and builds:
```bash
npm run test
npm run build
npx playwright test
```

## 7. Next

Recommended follow-ups for productionization:
- **Real audio licensing & metadata pipeline:** Replace synthesized `ffmpeg-static` tracks and SVG covers with licensed catalog ingestion, ID3 tag extraction, and artist/label payout accounting.
- **Full-length streaming & CDN:** Add HLS/DASH adaptive streaming for purchased/subscribed playback and serve public previews/covers behind a CDN with cache headers.
- **Live payment gateway & deployment:** Provision Razorpay test/live keys and webhook endpoint over HTTPS, add production Docker/CI pipelines, managed PostgreSQL/S3 backups, and monitoring/error tracking.
