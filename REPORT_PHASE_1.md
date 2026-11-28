# Soundshelf — Phase 1 Report

## 1. Status

| Gate Item | Status | Evidence |
| --- | --- | --- |
| `npm run test` passes at root (server and web) | **PASS** | `npm run test` -> server: 3 files, 17 tests passed; web: 2 files, 7 tests passed |
| `npm run build` passes at root with zero TypeScript errors | **PASS** | `npm run build` -> `tsc -p .` (server) and `tsc -b && vite build` (web) exited 0 |
| Fresh-clone setup from README works with listed commands only | **PASS** | Cloned to `%TEMP%\soundshelf-fresh-clone`, ran `Copy-Item .env.example server\.env`, `npm install`, `npm run infra:up`, `npm run db:migrate`, `npm run db:seed` (12 artists, 25 albums, 200 tracks, 2 users; 425 objects), `npm run dev` -> `GET /api/v1/albums?limit=5` returned 5 items (`total: 25`) |
| New user can sign up, search a seeded title, open album, preview 3 tracks with 0 console errors | **PASS** | Verified in browser (`http://localhost:5173`): signed up "Gate User", searched "Neon", opened "Silver Signals", previewed 3 tracks ("Midnight Echoes", "Electric Mirrors", "Lucid Orbits"), 0 console errors |
| Preview starts < ~500 ms and `GET /search?q=…` responds < 300 ms locally | **PASS** | Measured with `curl -w "%{time_total}"`: `GET /api/v1/search?q=neon` = `0.097360s` (HTTP 200); preview MP3 URL = `0.042571s` (HTTP 200, `audio/mpeg`) |
| Playback continues across page navigation | **PASS** | Verified in browser navigating `/album/:id` -> `/` -> `/search` while "Lucid Orbits" kept playing without restart |
| Layout intact at 360 px and 1440 px (no horizontal scroll, player usable) | **PASS** | Verified in browser: 6 album columns at 1440 px, 2 album columns and 56 px mini player bar at 360 px, no horizontal scroll |
| No API response contains `masterKey`/`passwordHash`; private bucket returns 403 | **PASS** | Recursive JSON assertions in `server/test/catalog.test.ts` + `auth.test.ts`; `curl` to `http://localhost:9000/music-private/masters/<id>.mp3` returned `403` |
| `DECISIONS.md` lists every unspecified choice; `BLOCKERS.md` empty or absent | **PASS** | `DECISIONS.md` updated with all Phase 1 choices; `BLOCKERS.md` is absent |

## 2. What was built

- **Step 1.1:** Initialized git repository, npm workspaces (`server`, `web`), `docker-compose.yml` (`postgres:16`, `pgsty/silo` S3/MinIO + bucket init), `.env.example`, `.gitignore`, `DECISIONS.md`.
- **Step 1.2:** Built Express 4 server skeleton (`config.ts`, `logger.ts`, `errors.ts`, `middleware/validate.ts`, `middleware/error.ts`, `routes/health.ts`, `app.ts`, `server.ts`) with Pino, Helmet, CORS, rate limiters, and JSON error formatting.
- **Step 1.3:** Defined Phase 1 Prisma schema (`User`, `Artist`, `Album`, `Track`), created `init` migration, added `prisma.ts` singleton, and wired `/api/v1/health` to `SELECT 1`.
- **Step 1.4:** Implemented S3/MinIO helper (`storage.ts`), deterministic SVG cover generator (`scripts/cover.ts`), `ffmpeg-static` 40 s master / 30 s preview generator (`scripts/audio.ts`), and idempotent `scripts/seed.ts` (12 artists, 25 albums, 200 tracks, 2 demo users).
- **Step 1.5:** Built JWT HTTP-only cookie auth (`middleware/auth.ts`, `routes/auth.ts`, `toUserDTO`) and Vitest + Supertest integration suite (`test/auth.test.ts`).
- **Step 1.6:** Implemented catalog and search DTOs and endpoints (`/genres`, `/albums`, `/albums/:id`, `/tracks`, `/tracks/:id`, `/artists/:id`, `/search`) with ranking and Vitest integration tests (`test/catalog.test.ts`, `test/search.test.ts`).
- **Step 1.7:** Scaffolded Vite 5 + React 18 + Tailwind 3.4 web foundation, dark/light theme tokens, API client, TanStack Query setup, `NavBar`, `Toaster`, `ProtectedRoute`/`AdminRoute`, auth pages, and formatting tests.
- **Step 1.8:** Built `HomePage`, `SearchPage` (300 ms URL-debounced search, genre/price filters, result tabs), `AlbumPage`, `TrackPage`, `AlbumCard`, `AlbumGrid`, `TrackRow`, and `GenrePills`.
- **Step 1.9:** Implemented module-level `HTMLAudioElement` Zustand store (`store/player.ts`), responsive `Player` bar (72 px desktop / 56 px mobile, seek, volume persistence, `Space` & arrow shortcuts, auto-advance), wired all play buttons, and added unit tests (`store/player.test.ts`).
- **Step 1.10:** Cleaned up `.gitignore`, documented setup and usage in `README.md`, verified fresh-clone setup, and passed all Phase 1 gate checks.

## 3. Test results

- **Server (`npm run test -w server`):** 3 files passed, **17 passed / 0 failed** (`test/auth.test.ts`: 8, `test/catalog.test.ts`: 6, `test/search.test.ts`: 3).
- **Web (`npm run test -w web`):** 2 files passed, **7 passed / 0 failed** (`src/lib/format.test.ts`: 2, `src/store/player.test.ts`: 5).
- **E2E (Phase 2):** Not applicable in Phase 1.

## 4. Decisions

Summary of [DECISIONS.md](file:///c:/Users/NAIRIT%20DAS/Desktop/Online%20Music%20System/DECISIONS.md):
- Stopped two pre-existing idle containers (`postgres16`, `minio`) occupying ports 5432 and 9000–9001 so `docker compose up -d` uses the documented ports.
- Used `pgsty/silo:RELEASE.2026-10-26T00-00-00Z` (already available locally, includes `mc`) in `docker-compose.yml` because `minio/minio` and `minio/mc` failed to pull with `pull access denied`.
- Used deterministic SHA-256-derived UUIDv4 IDs in `scripts/seed.ts` so re-running `npm run db:seed` matches existing MinIO keys and skips existing objects idempotently.
- Handled empty `?q=` with active genre/price filters on `/search` by querying `/albums` and `/tracks` directly so genre-pill links show filtered results immediately.
- Initialized the single module-level `HTMLAudioElement` lazily in `web/src/store/player.ts` so playback survives route transitions while allowing Vitest to stub `globalThis.Audio`.
- Used `typescript@5` and `@vitejs/plugin-react@4` in `web/` for Vite 5 compatibility, and extended Vitest's `expect` with `@testing-library/jest-dom/matchers` in `web/src/test/setup.ts`.

## 5. Blockers / known issues

None (`BLOCKERS.md` absent).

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
```

## 7. Next

Ready for Phase 2
