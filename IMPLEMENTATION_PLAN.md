# Soundshelf: Online Music Store, Implementation Plan (2 Phases)

This file is the single source of truth. It is written for an AI coding agent. Everything needed is in here: stack, versions, folder layout, schema, API, UI, steps, tests and gates. Do not ask questions; where something is not specified, choose the simplest option, and record the choice in `DECISIONS.md`.

---

## 0. Rules for the agent (read first)

1. **Do Phase 1 completely, run its gate, write the report, then STOP.** Start Phase 2 only when the user says so (or when this file is re-submitted with "Run Phase 2").
2. **Follow the steps in order.** After every step run its **Verify** commands. Do not continue until they pass. Commit after every step: `git commit -m "step 1.4: auth api"`.
3. **Use only the packages and versions listed in section 2.** Pin exact versions (no `^`/`~` for the ones marked "pin"). Do not upgrade, swap or add libraries without recording why in `DECISIONS.md`.
4. **Never fake results.** Do not mock a test to make it pass, do not skip failing tests, do not hardcode data the UI should fetch. If a step fails 3 times, write the problem into `BLOCKERS.md`, then continue with the next step that does not depend on it.
5. **Do not build features that are not in this file.** No streaming, no recommendations, no reviews, no social features, no subscriptions.
6. **Never expose master audio.** `masterKey` must never appear in any API response. Master files are only reachable through short-lived signed URLs after an ownership check.
7. **Never trust the client for prices.** Prices always come from the database.
8. **Keep it runnable at every commit.** `npm run dev` must start after every step from step 1.2 onward.
9. Write code in TypeScript (strict mode). No `any` except at library boundaries. Keep files under ~300 lines; split if longer.
10. Before the final report of each phase, run the complete test suite and the manual checklist in the gate.

---

## 1. Product summary and fixed decisions

**Soundshelf** is a web store where people discover, preview (30 seconds), buy and download digital music (tracks and albums). Admins manage the catalog. It is a prototype: real stack, real database, test payments only.

Fixed decisions (do not change):

| Topic | Decision |
| --- | --- |
| Currency | INR. Stored as integer **paise** (₹1 = 100 paise). Display with `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })`, hiding decimals when paise is a multiple of 100 |
| Sold items | Tracks and albums |
| Download format | MP3 only |
| Payments | A built-in **mock provider** is the default. Real Razorpay test mode is optional and only active when `PAYMENT_PROVIDER=razorpay` and keys are set |
| Hosting | Local only (Docker for database and storage; API and web run on the host) |
| Auth | Email + password, JWT in an HTTP-only cookie |
| Roles | `USER`, `ADMIN` |
| Search | Case-insensitive substring match (`ILIKE` via Prisma `contains` + `mode: 'insensitive'`), ranked in code: exact title match, then starts-with, then contains |
| Previews | Pre-cut 30-second MP3 clips stored in the public bucket. The client never receives the full file |
| Demo accounts | admin: `admin@soundshelf.test` / `Admin@12345`; user: `demo@soundshelf.test` / `Demo@12345` |

Ports: web `5173`, API `4000`, PostgreSQL `5432`, MinIO API `9000`, MinIO console `9001`.

---

## 2. Tech stack (exact)

Node.js **20 LTS** and npm **10**. Monorepo with npm workspaces.

**Server** (`server/`), CommonJS TypeScript run with `tsx`:

| Purpose | Package |
| --- | --- |
| HTTP | `express@4` (pin major 4; do NOT use 5), `cors`, `helmet`, `cookie-parser`, `express-rate-limit@7` |
| Validation | `zod@3` |
| Auth | `jsonwebtoken`, `bcryptjs` (use bcryptjs, not bcrypt, to avoid native builds) |
| Database | `prisma@5.22.0` and `@prisma/client@5.22.0` (pin both) |
| Storage | `@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner` |
| Logging | `pino`, `pino-http`, `pino-pretty` (dev) |
| Audio | `ffmpeg-static` (provides the ffmpeg binary path; no system ffmpeg needed) |
| Config | `dotenv` |
| Payments (Phase 2) | `razorpay` |
| Dev/test | `typescript`, `tsx`, `vitest@2`, `supertest`, `@types/express`, `@types/cookie-parser`, `@types/cors`, `@types/jsonwebtoken`, `@types/supertest`, `@types/node@20` |

**Web** (`web/`):

| Purpose | Package |
| --- | --- |
| Build | `vite@5`, `@vitejs/plugin-react`, `typescript` |
| UI | `react@18`, `react-dom@18`, `react-router-dom@6`, `lucide-react`, `clsx` |
| Styling | `tailwindcss@3.4`, `postcss`, `autoprefixer` (use Tailwind 3, not 4) |
| Data/state | `@tanstack/react-query@5`, `zustand@4` |
| Tests | `vitest@2`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom` |

**Root** dev deps: `concurrently`, `@playwright/test` (Phase 2).

---

## 3. Repository layout

```
soundshelf/
├─ package.json                 # workspaces: ["server","web"]; scripts below
├─ docker-compose.yml
├─ .env.example                 # copy to server/.env
├─ .gitignore                   # node_modules, dist, .env, .env.test, playwright-report, test-results
├─ README.md
├─ DECISIONS.md                 # every non-specified choice you made
├─ BLOCKERS.md                  # only if something could not be solved
├─ server/
│  ├─ package.json, tsconfig.json, vitest.config.ts, .env (git-ignored), .env.test (git-ignored)
│  ├─ prisma/schema.prisma, prisma/migrations/
│  ├─ scripts/                  # seed.ts, audio.ts (ffmpeg helpers), cover.ts (SVG covers)
│  ├─ test/                     # globalSetup.ts, helpers.ts, *.test.ts
│  └─ src/
│     ├─ server.ts              # starts listening
│     ├─ app.ts                 # export createApp(opts?: { rateLimit?: boolean })
│     ├─ config.ts              # zod-validated env
│     ├─ logger.ts, prisma.ts, storage.ts, errors.ts, dto.ts
│     ├─ middleware/            # auth.ts (requireAuth, optionalAuth, requireAdmin), validate.ts, error.ts
│     └─ routes/                # health.ts, auth.ts, catalog.ts, search.ts (+ Phase 2: cart.ts, orders.ts, library.ts, wishlist.ts, admin.ts, webhooks.ts)
├─ web/
│  ├─ package.json, vite.config.ts, tailwind.config.ts, postcss.config.js, index.html
│  └─ src/
│     ├─ main.tsx, App.tsx (router), index.css
│     ├─ lib/ (api.ts, format.ts, types.ts, queryClient.ts)
│     ├─ store/ (player.ts, theme.ts; Phase 2: cart.ts)
│     ├─ components/ (layout, cards, TrackRow, Player, states, ui)
│     ├─ pages/
│     └─ hooks/
└─ e2e/                         # Phase 2: Playwright
```

Root `package.json` scripts:

```json
{
  "scripts": {
    "infra:up": "docker compose up -d",
    "infra:down": "docker compose down",
    "dev": "concurrently -n api,web -c blue,magenta \"npm run dev -w server\" \"npm run dev -w web\"",
    "db:migrate": "npm run db:migrate -w server",
    "db:seed": "npm run db:seed -w server",
    "test": "npm run test -w server && npm run test -w web",
    "build": "npm run build -w server && npm run build -w web"
  }
}
```

Server scripts: `dev` = `tsx watch src/server.ts`, `build` = `tsc -p .`, `start` = `node dist/server.js`, `test` = `vitest run`, `db:migrate` = `prisma migrate dev`, `db:seed` = `tsx scripts/seed.ts`. Web scripts: `dev` = `vite`, `build` = `tsc -b && vite build`, `test` = `vitest run`.

---

## 4. Infrastructure and environment

### 4.1 `docker-compose.yml`

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_USER: musicstore
      POSTGRES_PASSWORD: musicstore
      POSTGRES_DB: musicstore
    ports: ["5432:5432"]
    volumes: ["pgdata:/var/lib/postgresql/data"]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U musicstore -d musicstore"]
      interval: 3s
      timeout: 3s
      retries: 20

  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin
    ports: ["9000:9000", "9001:9001"]
    volumes: ["miniodata:/data"]

  minio-init:
    image: minio/mc
    depends_on: [minio]
    restart: "no"
    entrypoint: >
      /bin/sh -c "
      until mc alias set local http://minio:9000 minioadmin minioadmin; do sleep 1; done;
      mc mb -p local/music-public;
      mc mb -p local/music-private;
      mc anonymous set download local/music-public;
      exit 0;"

volumes:
  pgdata:
  miniodata:
```

MinIO allows browser requests from any origin by default, so browser uploads/downloads to `localhost:9000` work without extra CORS setup. The `music-public` bucket is anonymous-read; `music-private` is not.

### 4.2 `.env.example` (copy to `server/.env`; also make `server/.env.test` with `NODE_ENV=test`, `DATABASE_URL=...musicstore_test...`, `PAYMENT_PROVIDER=mock`)

```
NODE_ENV=development
PORT=4000
DATABASE_URL=postgresql://musicstore:musicstore@localhost:5432/musicstore?schema=public
JWT_SECRET=change-me-to-a-long-random-string-of-at-least-32-characters
JWT_EXPIRES_IN=7d
WEB_ORIGIN=http://localhost:5173
S3_ENDPOINT=http://localhost:9000
S3_REGION=us-east-1
S3_ACCESS_KEY=minioadmin
S3_SECRET_KEY=minioadmin
S3_BUCKET_PUBLIC=music-public
S3_BUCKET_PRIVATE=music-private
PUBLIC_ASSET_BASE_URL=http://localhost:9000/music-public
PAYMENT_PROVIDER=mock
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
DOWNLOAD_LIMIT=5
DOWNLOAD_URL_TTL_SECONDS=900
```

`config.ts` parses these with zod and throws a clear error listing every missing/invalid variable. `JWT_SECRET` must be at least 32 characters.

---

## 5. Conventions

- **Base path:** `/api/v1`. In development the web app proxies `/api` to `http://localhost:4000` (Vite `server.proxy`), so the browser only talks to `localhost:5173` and cookies are same-origin. Still enable CORS for `WEB_ORIGIN` with `credentials: true`.
- **IDs:** UUID strings. Validate every `:id` param with `z.string().uuid()`; invalid → 400.
- **Money:** integer paise everywhere (DB, API, client state). Format only at render time.
- **Dates:** ISO 8601 strings in JSON.
- **Pagination:** query `page` (default 1, min 1) and `limit` (default 20, max 50). Response `{ items, page, limit, total }`.
- **Errors:** always `{ "error": { "code": string, "message": string, "details"?: unknown } }`.

  | HTTP | code |
  | --- | --- |
  | 400 | `VALIDATION_ERROR` (details = zod issues) |
  | 401 | `UNAUTHORIZED` |
  | 403 | `FORBIDDEN`, `NOT_OWNED`, `DOWNLOAD_LIMIT_REACHED` |
  | 404 | `NOT_FOUND` |
  | 409 | `CONFLICT`, `ALREADY_OWNED`, `HAS_PURCHASES`, `ORDER_NOT_PENDING`, `CART_CHANGED` |
  | 429 | `RATE_LIMITED` |
  | 500 | `INTERNAL` (never leak stack traces or SQL) |

  Implement an `AppError(status, code, message, details?)` class and one central error middleware. Wrap async route handlers so rejections reach it (write a small `asyncHandler`).
- **Validation:** one `validate({ body?, query?, params? })` middleware using zod; parsed values replace `req.body/query/params`.
- **Auth cookie:** name `token`, `httpOnly: true`, `sameSite: 'lax'`, `secure: NODE_ENV === 'production'`, `maxAge` 7 days, `path: '/'`. JWT payload `{ sub: userId, role }`, signed with `JWT_SECRET`, expiry `JWT_EXPIRES_IN`.
- **Passwords:** min 8 chars, at least one letter and one number; hash with `bcryptjs` cost 12 (cost 4 when `NODE_ENV=test` to keep tests fast). Login failure message is always `Invalid email or password` (same for unknown email and wrong password). Emails are lower-cased and trimmed before storing/looking up.
- **Rate limits** (`express-rate-limit`): 100 requests/minute/IP globally, 10/minute on `/auth/login` and `/auth/signup`. `createApp({ rateLimit })` defaults to `false` when `NODE_ENV==='test'` and `true` otherwise, so tests are not throttled; one dedicated test builds the app with `rateLimit: true` to prove the limiter works.
- **Logging:** `pino-http` with request ids; `pino-pretty` in development; never log passwords, cookies or tokens (use pino `redact`).
- **Security headers:** `helmet()` defaults.
- **Storage keys** (deterministic): covers `covers/<albumId>.<ext>`, previews `previews/<trackId>.mp3` (public bucket); masters `masters/<trackId>.mp3` (private bucket). Public URL = `PUBLIC_ASSET_BASE_URL + '/' + key`.

---

## 6. Data model (Prisma)

### 6.1 Phase 1 schema (`server/prisma/schema.prisma`)

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  USER
  ADMIN
}

model User {
  id           String   @id @default(uuid())
  email        String   @unique
  passwordHash String
  name         String
  role         Role     @default(USER)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
}

model Artist {
  id        String   @id @default(uuid())
  name      String   @unique
  bio       String   @default("")
  imageKey  String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
  albums    Album[]
  tracks    Track[]
}

model Album {
  id          String   @id @default(uuid())
  artistId    String
  title       String
  genre       String
  releaseDate DateTime
  pricePaise  Int
  coverKey    String
  featured    Boolean  @default(false)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  artist      Artist   @relation(fields: [artistId], references: [id], onDelete: Restrict)
  tracks      Track[]

  @@index([genre])
  @@index([releaseDate])
  @@index([title])
}

model Track {
  id          String   @id @default(uuid())
  albumId     String
  artistId    String
  title       String
  trackNo     Int
  durationSec Int
  genre       String
  pricePaise  Int
  previewKey  String?
  masterKey   String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  album       Album    @relation(fields: [albumId], references: [id], onDelete: Cascade)
  artist      Artist   @relation(fields: [artistId], references: [id], onDelete: Restrict)

  @@unique([albumId, trackNo])
  @@index([title])
  @@index([genre])
}
```

Run: `npx prisma migrate dev --name init` (inside `server/`).

### 6.2 Phase 2 additions (new migration `phase2_commerce`)

Add these models, and add the back-relations shown in comments to `User` and `Track`:

```prisma
enum ItemType {
  TRACK
  ALBUM
}

enum OrderStatus {
  PENDING
  PAID
  FAILED
}

model Cart {
  id        String     @id @default(uuid())
  userId    String     @unique
  createdAt DateTime   @default(now())
  updatedAt DateTime   @updatedAt
  user      User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  items     CartItem[]
}

model CartItem {
  id        String   @id @default(uuid())
  cartId    String
  itemType  ItemType
  itemId    String   // polymorphic: Track.id or Album.id (validated in code, no FK)
  createdAt DateTime @default(now())
  cart      Cart     @relation(fields: [cartId], references: [id], onDelete: Cascade)

  @@unique([cartId, itemType, itemId])
}

model Order {
  id                String      @id @default(uuid())
  userId            String
  status            OrderStatus @default(PENDING)
  totalPaise        Int
  currency          String      @default("INR")
  provider          String      // "mock" | "razorpay"
  providerOrderId   String?     @unique
  providerPaymentId String?
  paidAt            DateTime?
  createdAt         DateTime    @default(now())
  updatedAt         DateTime    @updatedAt
  user              User        @relation(fields: [userId], references: [id], onDelete: Cascade)
  items             OrderItem[]
  libraryItems      LibraryItem[]

  @@index([userId, createdAt])
  @@index([status, paidAt])
}

model OrderItem {
  id         String   @id @default(uuid())
  orderId    String
  itemType   ItemType
  itemId     String
  title      String   // snapshot at purchase time
  artistName String   // snapshot
  pricePaise Int      // snapshot
  order      Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
}

model LibraryItem {
  id            String   @id @default(uuid())
  userId        String
  trackId       String
  orderId       String
  downloadCount Int      @default(0)
  createdAt     DateTime @default(now())
  user          User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  track         Track    @relation(fields: [trackId], references: [id], onDelete: Restrict)
  order         Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)

  @@unique([userId, trackId])
}

model WishlistItem {
  id        String   @id @default(uuid())
  userId    String
  itemType  ItemType
  itemId    String
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, itemType, itemId])
}

// In User add:  cart Cart?  orders Order[]  library LibraryItem[]  wishlist WishlistItem[]
// In Track add: libraryItems LibraryItem[]
```

---

## 7. Seed data (`server/scripts/seed.ts`, command `npm run db:seed`)

**Idempotent**: running it twice leaves identical catalog data (same titles, counts, prices). It deletes and recreates catalog rows (in Phase 2 it also clears carts, orders, library items, wishlist items first, in foreign-key-safe order) and upserts the two demo users (never deletes users). Storage objects are skipped if they already exist (check with `HeadObject`), unless `--force` is passed.

**Content**

- 12 fictional artists: Neon Harbor, Velvet Static, Marigold Lane, Orbit & Ember, Quiet Monsoon, Saffron Circuit, Midnight Rickshaw, Glass Orchard, Tidal Rooms, Copper Skyline, Lunar Bazaar, Ivory Compass. Each gets a 1-2 sentence bio.
- 8 genres: Rock, Pop, Jazz, Electronic, Hip-Hop, Classical, Indie, Ambient. Each artist has one primary genre (assign in order, wrapping around).
- **25 albums**: artists 1-11 have 2 albums, artist 12 has 3. **8 tracks per album = 200 tracks**.
- Titles: build deterministically from two word lists of 16 words each (adjectives and nouns, e.g. "Golden/Silent/Electric/…" and "Rivers/Signals/Gardens/…"). Album title = `<Adj> <Noun>`; track titles = a different deterministic combo per track. All titles within an album must be unique and no title may be empty. Use a seeded pseudo-random generator (e.g. mulberry32 with a fixed seed) so output never changes between runs.
- Prices: track ₹15-₹25 (1500-2500 paise, multiples of 100); album ₹149-₹249 (14900-24900 paise, multiples of 100).
- `releaseDate`: album *n* (0-based) = 2025-01-15 plus 24×n days. `featured = true` for the first album of the first six artists.
- Track `durationSec` = 40 (masters are 40 s), `genre` = album genre.
- **Covers**: generate a 600×600 SVG per album (two-colour gradient derived from the album's index plus the album initials in large text), upload to the public bucket as `covers/<albumId>.svg` with `Content-Type: image/svg+xml`.
- **Audio** (synthesized, so there are no licensing issues): for each track generate a 40 s mono MP3 with ffmpeg (`ffmpeg-static`), e.g.

  ```
  ffmpeg -y -f lavfi -i "sine=frequency=<F>:duration=40" -af "tremolo=f=4:d=0.4,afade=t=in:d=0.5,afade=t=out:st=39:d=1" -ac 1 -b:a 64k master.mp3
  ffmpeg -y -i master.mp3 -t 30 -c copy preview.mp3
  ```

  `<F>` comes from a pentatonic scale (220, 247, 277, 330, 370, 440, 494, 554 Hz) chosen by track index so tracks sound different. Upload `masters/<trackId>.mp3` to the **private** bucket and `previews/<trackId>.mp3` to the **public** bucket. Set `previewKey`/`masterKey` accordingly. Run ffmpeg with `child_process.execFile` and the path from `require('ffmpeg-static')`; temp files go in `os.tmpdir()` and are removed afterwards.
- Users: `admin@soundshelf.test` (role ADMIN, name "Admin") and `demo@soundshelf.test` (role USER, name "Demo Listener"), passwords as in section 1.
- At the end print a summary: counts of artists/albums/tracks/users and the number of storage objects created vs skipped.

---

## 8. API reference

All paths are under `/api/v1`. "Auth" column: **Public**, **User** (valid cookie), **Admin** (role ADMIN).

### 8.1 DTO shapes (TypeScript; mirror them in `web/src/lib/types.ts`)

```ts
interface Paged<T> { items: T[]; page: number; limit: number; total: number }
interface UserDTO { id: string; email: string; name: string; role: 'USER' | 'ADMIN' }
interface ArtistRef { id: string; name: string }
interface ArtistDTO { id: string; name: string; bio: string; imageUrl: string | null }
interface AlbumSummaryDTO {
  id: string; title: string; coverUrl: string; genre: string; releaseDate: string;
  pricePaise: number; trackCount: number; featured: boolean; artist: ArtistRef;
  // Phase 2 (optionalAuth): ownedTrackCount: number; inWishlist: boolean
}
interface TrackDTO {
  id: string; title: string; trackNo: number; durationSec: number; genre: string;
  pricePaise: number; previewUrl: string | null;
  album: { id: string; title: string; coverUrl: string }; artist: ArtistRef;
  // Phase 2 (optionalAuth): owned: boolean; inWishlist: boolean
}
interface AlbumDetailDTO extends AlbumSummaryDTO { tracks: TrackDTO[] } // sorted by trackNo asc
```

`masterKey` and `passwordHash` are never serialized. Build DTOs only through functions in `dto.ts` (`toTrackDTO`, `toAlbumSummaryDTO`, …), never by returning Prisma rows directly.

### 8.2 Phase 1 endpoints

| Method | Path | Auth | Behaviour |
| --- | --- | --- | --- |
| GET | `/health` | Public | `{ "status": "ok", "db": "up" }`; runs `SELECT 1`; returns 503 with `"db": "down"` if the query fails |
| POST | `/auth/signup` | Public | Body `{ email, password, name }` (name 1-60 chars). Creates a USER, sets the cookie, returns 201 `{ user: UserDTO }`. Duplicate email → 409 `CONFLICT` |
| POST | `/auth/login` | Public | Body `{ email, password }`. Sets cookie, returns `{ user }`. Wrong credentials → 401 `UNAUTHORIZED` |
| POST | `/auth/logout` | Public | Clears the cookie, returns 204 |
| GET | `/auth/me` | User | Returns `{ user }` loaded from the database; 401 if missing/invalid cookie or the user no longer exists |
| GET | `/genres` | Public | `{ items: string[] }` distinct album genres, alphabetical |
| GET | `/albums` | Public | Query: `genre?`, `artistId?`, `featured?=true`, `sort?=newest\|price_asc\|price_desc\|title` (default `newest`), `page`, `limit`. Returns `Paged<AlbumSummaryDTO>` |
| GET | `/albums/:id` | Public | `AlbumDetailDTO`; 404 if unknown |
| GET | `/tracks` | Public | Query: `genre?`, `albumId?`, `artistId?`, `minPrice?`, `maxPrice?` (paise), `sort?=newest\|price_asc\|price_desc\|title`, `page`, `limit`. `minPrice > maxPrice` → 400. Returns `Paged<TrackDTO>` |
| GET | `/tracks/:id` | Public | `TrackDTO`; 404 if unknown |
| GET | `/artists/:id` | Public | `{ artist: ArtistDTO, albums: AlbumSummaryDTO[], popularTracks: TrackDTO[] }` (popular = the first 5 tracks of the artist ordered by album release date desc, then track number) |
| GET | `/search` | Public | Query: `q` (trimmed, 1-80 chars, required), `genre?`, `minPrice?`, `maxPrice?`, `limit?` (default 10, max 20). Returns `{ tracks: TrackDTO[], albums: AlbumSummaryDTO[], artists: ArtistDTO[] }`. Tracks match on track title, album title or artist name; albums on album title or artist name; artists on name. Genre/price filters apply to tracks and albums only. Ranking: exact (case-insensitive) title match first, then starts-with, then contains, then alphabetical |

### 8.3 Phase 2 endpoints

| Method | Path | Auth | Behaviour |
| --- | --- | --- | --- |
| (changes) | `/albums`, `/albums/:id`, `/tracks`, `/tracks/:id`, `/search`, `/artists/:id` | optionalAuth | Add `owned`/`ownedTrackCount`/`inWishlist` fields (always `false`/`0` for anonymous) |
| POST | `/cart/resolve` | Public | Body `{ items: { itemType, itemId }[] }` (max 50). Returns `CartDTO` (not persisted) with current prices; silently drops unknown ids. Used for guest carts |
| GET | `/cart` | User | The user's persisted `CartDTO` (create the cart row lazily). Drops items that no longer exist or are already owned |
| POST | `/cart/items` | User | Body `{ itemType, itemId }`. 404 if the item does not exist; 409 `ALREADY_OWNED` if the track is owned (or all tracks of the album are owned); a duplicate add is idempotent (returns the cart unchanged). Returns `CartDTO` |
| DELETE | `/cart/items/:id` | User | Removes by `CartItem.id`; 404 if it is not in the user's cart. Returns `CartDTO` |
| POST | `/cart/merge` | User | Body `{ items: { itemType, itemId }[] }`. Adds each valid, non-owned item (skip silently otherwise), returns `CartDTO` |
| POST | `/orders` | User | Builds a **PENDING** order from the server cart using current DB prices. Empty cart → 400. Any owned item → remove it from the cart and return 409 `CART_CHANGED`. Creates `OrderItem` snapshots. Calls the payment provider's `createOrder`. Returns 201 `{ order: OrderDTO, payment: { provider, providerOrderId, amountPaise, currency, keyId? } }` |
| POST | `/orders/:id/verify` | User | See 8.4. Idempotent |
| GET | `/orders` | User | `Paged<OrderDTO>` newest first (only the caller's orders) |
| GET | `/orders/:id` | User | `OrderDTO`; 404 if not the caller's |
| POST | `/webhooks/razorpay` | Signature | Only mounted when `PAYMENT_PROVIDER=razorpay`. Uses `express.raw` for this route (registered before `express.json`). Verifies `x-razorpay-signature` against `RAZORPAY_WEBHOOK_SECRET`; on `order.paid` / `payment.captured` runs the same `markOrderPaid` routine. Always answers 200 for valid signatures, 400 for invalid |
| GET | `/library` | User | `{ items: { track: TrackDTO, purchasedAt: string, downloadsUsed: number, downloadsRemaining: number }[] }` newest purchase first |
| POST | `/library/:trackId/download` | User | If not owned → 403 `NOT_OWNED`. If `downloadCount >= DOWNLOAD_LIMIT` → 403 `DOWNLOAD_LIMIT_REACHED`. Otherwise atomically increment (`updateMany` with `where: { downloadCount: { lt: LIMIT } }`; if 0 rows updated treat as limit reached) and return `{ url, expiresInSeconds: 900, downloadsRemaining }`. `url` is a presigned S3 GET for the private master with `ResponseContentDisposition: attachment; filename="<Artist> - <Title>.mp3"` (sanitize the filename) |
| GET | `/wishlist` | User | `{ tracks: TrackDTO[], albums: AlbumSummaryDTO[] }` |
| POST | `/wishlist` | User | Body `{ itemType, itemId }`; idempotent; 404 if the item does not exist; returns 204 |
| DELETE | `/wishlist/:itemType/:itemId` | User | Idempotent; 204 |
| GET | `/admin/artists` | Admin | `{ items: ArtistDTO[] }` |
| POST/PUT/DELETE | `/admin/artists[/:id]` | Admin | Create/update (`name`, `bio`); delete → 409 `CONFLICT` if the artist has albums |
| GET | `/admin/albums` | Admin | `Paged<AlbumSummaryDTO>` with `q?` title filter |
| POST | `/admin/albums` | Admin | Body `{ artistId, title, genre, releaseDate, pricePaise, coverKey, featured? }`; `pricePaise` integer 100-1000000 |
| PUT | `/admin/albums/:id` | Admin | Same fields, all optional |
| DELETE | `/admin/albums/:id` | Admin | 409 `HAS_PURCHASES` if any of its tracks is in any `LibraryItem`; otherwise deletes the album, its tracks and their storage objects |
| POST | `/admin/tracks` | Admin | Body `{ albumId, title, trackNo, pricePaise, genre?, masterKey }` (`artistId` taken from the album; `genre` defaults to the album's; `durationSec` initially 0; `trackNo` unique per album → 409) |
| PUT | `/admin/tracks/:id` | Admin | Update `title`, `trackNo`, `pricePaise`, `genre`, `masterKey` |
| DELETE | `/admin/tracks/:id` | Admin | 409 `HAS_PURCHASES` if owned by anyone |
| POST | `/admin/tracks/:id/generate-preview` | Admin | Downloads the master from the private bucket to a temp file, reads its duration from ffmpeg's stderr (`Duration: HH:MM:SS.xx`), cuts a 30-second preview (or the whole file if shorter) with ffmpeg, uploads it to the public bucket as `previews/<trackId>.mp3`, sets `previewKey` and `durationSec`. Synchronous. Returns `TrackDTO`. Reject masters over 50 MB (check `ContentLength` via `HeadObject`) with 400 |
| POST | `/admin/uploads/sign` | Admin | Body `{ kind: 'cover' \| 'master', contentType, entityId }`. Allowed content types: cover `image/jpeg`, `image/png`, `image/webp`, `image/svg+xml`; master `audio/mpeg`. Returns `{ uploadUrl, key, bucket }` where `uploadUrl` is a presigned PUT (expires 10 minutes) and `key` is `covers/<entityId>.<ext>` or `masters/<entityId>.mp3`. The browser PUTs the file directly to `uploadUrl` with the same `Content-Type` |
| GET | `/admin/stats` | Admin | See 8.5 |

### 8.4 Payments and order verification (Phase 2)

Define one interface in `server/src/payments/provider.ts`:

```ts
interface PaymentProvider {
  name: 'mock' | 'razorpay';
  createOrder(order: { id: string; amountPaise: number; currency: string }): Promise<{ providerOrderId: string; keyId?: string }>;
  verifyPayment(order: { id: string; providerOrderId: string }, input: unknown): Promise<
    { ok: true; providerPaymentId: string } | { ok: false; reason: string }
  >;
}
```

- **MockProvider:** `createOrder` returns `providerOrderId = "mock_" + order.id`. `verifyPayment` accepts `{ outcome: 'success' | 'failure' }`: success → `{ ok: true, providerPaymentId: "mock_pay_" + random }`; failure → `{ ok: false }`. The mock is only usable when `PAYMENT_PROVIDER=mock`.
- **RazorpayProvider** (step 2.11): `createOrder` calls `razorpay.orders.create({ amount, currency: 'INR', receipt: order.id })`. `verifyPayment` expects `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }` and checks `HMAC_SHA256(key_secret, order_id + "|" + payment_id)` in hex using `crypto.timingSafeEqual`.
- `getProvider()` reads `PAYMENT_PROVIDER`. If it is `razorpay` but keys are missing, `config.ts` must fail at startup with a clear message.

`POST /orders/:id/verify` logic (must be safe under retries and concurrency):

1. Load the order; it must belong to the caller, otherwise 404.
2. If `status === 'PAID'` → return 200 `{ order }` (idempotent, no changes).
3. If `status === 'FAILED'` → 409 `ORDER_NOT_PENDING`.
4. Call `provider.verifyPayment`.
   - Not ok → set `FAILED` (only `where: { id, status: 'PENDING' }`), keep the cart untouched, return 402 `{ error: { code: 'PAYMENT_FAILED', message } }`.
   - Ok → call `markOrderPaid(orderId, providerPaymentId)`.
5. `markOrderPaid` runs in **one Prisma transaction**: `updateMany({ where: { id, status: 'PENDING' }, data: { status: 'PAID', paidAt: now, providerPaymentId } })`; if `count === 0` (someone else already finished it) do nothing else; otherwise expand order items into track ids (an ALBUM item expands to all of that album's track ids), `createMany({ data, skipDuplicates: true })` into `LibraryItem`, and delete the matching items from the user's cart (all cart items that were part of the order). Return the refreshed order.

Required property: calling verify twice, or sequentially twice in parallel, produces exactly one set of library rows and one `paidAt`.

`OrderDTO`:

```ts
interface OrderDTO {
  id: string; receiptNumber: string; // "SS-" + YYYYMMDD(createdAt) + "-" + last 6 chars of id, upper-case
  status: 'PENDING' | 'PAID' | 'FAILED'; totalPaise: number; currency: 'INR';
  createdAt: string; paidAt: string | null; provider: string;
  items: { itemType: 'TRACK' | 'ALBUM'; itemId: string; title: string; artistName: string; pricePaise: number }[];
}
interface CartItemDTO { id: string; itemType: 'TRACK' | 'ALBUM'; itemId: string; title: string; artistName: string; coverUrl: string; pricePaise: number }
interface CartDTO { items: CartItemDTO[]; totalPaise: number; itemCount: number }
```

### 8.5 Admin stats (Phase 2)

`GET /admin/stats` returns, for orders with `status = PAID` and `paidAt` in the last 30 days (aggregate in JavaScript from a single Prisma query; no raw SQL):

```ts
{
  revenuePaise: number; orderCount: number; unitsSold: number;
  topItems: { itemType: 'TRACK'|'ALBUM'; itemId: string; title: string; artistName: string; units: number; revenuePaise: number }[]; // top 5 by units
  daily: { date: string /* YYYY-MM-DD */; revenuePaise: number; orders: number }[]; // exactly 30 entries, oldest first, zero-filled
}
```

---

## 9. Frontend specification

### 9.1 Look and feel

Store name "Soundshelf". Dark-first with a light theme toggle (stored in `localStorage`, defaults to the system preference). Use CSS variables for colours, referenced from `tailwind.config.ts`:

| Token | Dark | Light |
| --- | --- | --- |
| `--bg` | `#0b0b10` | `#f7f7fb` |
| `--surface` | `#14141c` | `#ffffff` |
| `--border` | `#24242f` | `#e2e2ec` |
| `--text` | `#f2f2f7` | `#14141c` |
| `--muted` | `#9a9ab0` | `#5f5f75` |
| `--accent` | `#7c5cff` | `#6a49f0` |
| `--accent-fg` | `#ffffff` | `#ffffff` |
| `--success` | `#22c55e` | `#15803d` |
| `--danger` | `#ef4444` | `#b91c1c` |

Cards use 12px radius, buttons 10px, pills fully round. Font stack: `Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` (no external font downloads). Album art always leads: square images with `aspect-ratio: 1/1`, `object-fit: cover`, and a neutral placeholder block while loading.

Breakpoints: 640, 1024, 1280 px. Album grids: 2 columns (<640), 3 (≥640), 4 (≥1024), 6 (≥1280). Content max width 1280px, side padding 16px (24px ≥1024).

### 9.2 Routes

| Route | Page | Phase |
| --- | --- | --- |
| `/` | Home | 1 |
| `/search` | Search (`?q=&genre=&minPrice=&maxPrice=&tab=`) | 1 |
| `/album/:id` | Album | 1 |
| `/track/:id` | Track | 1 |
| `/artist/:id` | Artist | 2 |
| `/login`, `/signup` | Auth (accept `?next=` for the post-login redirect, only same-origin paths) | 1 |
| `/cart` | Cart | 2 |
| `/checkout` | Checkout (protected) | 2 |
| `/order/:id/confirmation` | Confirmation (protected) | 2 |
| `/library` | My library (protected) | 2 |
| `/orders`, `/orders/:id` | Order history and receipt (protected) | 2 |
| `/wishlist` | Wishlist (protected) | 2 |
| `/admin`, `/admin/albums`, `/admin/albums/new`, `/admin/albums/:id` | Admin (role ADMIN only; others see a 403 page) | 2 |
| `*` | Not found | 1 |

Every route has an `errorElement`. Pages show **skeletons** while loading, an **empty state** (icon + sentence) for empty lists, and an **error state** (message + "Try again") when a request fails.

### 9.3 Pages (Phase 1)

- **Home:** hero banner for the first featured album (cover, title, artist, "View album" button); "Featured albums" (6, grid); "New releases" (12 newest albums); "Browse by genre" (pill links to `/search?genre=…`); "Fresh tracks" (8 newest tracks as `TrackRow`s).
- **Search:** input in the nav (Enter goes to `/search?q=…`); on the page the input updates the URL (`replace`) with a **300 ms debounce**. Tabs: Tracks, Albums, Artists, each showing a count. Filters: genre select (from `/genres`) and min/max price inputs in **rupees** (convert to paise). Empty query shows genre pills instead of results. No results shows "No matches for “q”".
- **Album:** large cover, title, artist (link), genre, release year, track count, album price. "Play album" starts the preview queue with all tracks. Track list rows. (Phase 2 adds "Add album to cart" and the heart.)
- **Track:** cover, title, artist, album (links), duration, price, play button, "More from this album" list.
- **Login / Signup:** labelled fields, inline validation messages (password rules visible), server error shown above the form, submit button shows a spinner and is disabled while pending. On success: invalidate the `me` query and redirect to `next` or `/`.
- **Navigation bar:** logo, search box, "Browse" link, theme toggle, and either "Log in" / "Sign up" or a user menu (name, Library*, Orders*, Wishlist*, Log out; *Phase 2). On phones the search box collapses into an icon that expands.

### 9.4 Components

`NavBar`, `AlbumCard`, `TrackRow`, `Player`, `Skeleton`, `EmptyState`, `ErrorState`, `Toaster` (aria-live="polite"), `Spinner`, `PriceTag`, `Button`, `ProtectedRoute` (redirects anonymous users to `/login?next=<current path>`), `AdminRoute`.

`TrackRow`: track number or equalizer icon (when playing), cover thumbnail (optional), title + artist, duration (`m:ss`), price, play/pause button. Clicking the play button or double-clicking the row plays that track with the visible list as the queue. Phase 2 adds Add-to-cart (or "Owned" badge) and a heart toggle.

### 9.5 Player (the most important component)

- One module-level `HTMLAudioElement` created once (`new Audio()`), **outside React**, so playback survives route changes. Controlled through a Zustand store `usePlayer`:
  `queue: TrackDTO[]`, `index: number`, `isPlaying`, `currentTime`, `duration`, `volume` (0-1, persisted in `localStorage`), actions `play(track, queue?)`, `toggle()`, `next()`, `prev()`, `seek(seconds)`, `setVolume(v)`, `close()`.
- `play` sets `audio.src = track.previewUrl` and calls `audio.play()`; handle the returned promise (autoplay rejection → toast "Press play to start"). If `previewUrl` is null: toast "Preview not available" and skip to the next playable track.
- Listen to `timeupdate`, `loadedmetadata`, `ended` (auto-advance to next; stop at the end of the queue), `error` (toast "Could not load preview").
- UI: fixed bottom bar (72 px; 56 px mini bar below 640 px): cover 48 px, title/artist, prev/play-pause/next, seek slider with elapsed/total time, volume slider (hidden below 640 px), a small "30s preview" badge, close button. The page gets bottom padding equal to the bar height while the player is visible so content is never covered.
- Keyboard: `Space` toggles play/pause when focus is not inside an input/textarea/select; `ArrowLeft/ArrowRight` change the seek slider by 5 s when it has focus. All controls have `aria-label`s; the slider has `aria-valuetext` like "0:12 of 0:30".
- Preview must start within ~500 ms on localhost.

### 9.6 Data layer

`lib/api.ts`: a small `fetch` wrapper with `credentials: 'include'`, JSON handling, and a typed `ApiError { status, code, message, details }` built from the error format in section 5. TanStack Query defaults: `staleTime` 60 s, `retry: 1` (no retry on 4xx), `refetchOnWindowFocus: true`. Query keys: `['me']`, `['albums', params]`, `['album', id]`, `['tracks', params]`, `['track', id]`, `['artist', id]`, `['search', params]`, `['genres']` (+ Phase 2 keys). Mutations invalidate the relevant keys.

### 9.7 Accessibility and quality bar

Semantic landmarks (`header`, `nav`, `main`), one `h1` per page, visible focus rings, colour contrast WCAG AA, alt text for covers ("Cover of <album> by <artist>"), form labels, `aria-live` toasts, `prefers-reduced-motion` respected, all interactive elements reachable by keyboard. No console errors or warnings at runtime.

---

# PHASE 1: Core store (accounts, catalog, search, previews)

**Goal:** a visitor can sign up and log in, browse and search the seeded catalog, open album and track pages, and hear 30-second previews that keep playing while navigating, on both phone and desktop widths. No cart or payments yet.

### Step 1.1: Repository and infrastructure
- `git init`; create the layout from section 3, root `package.json` with workspaces and scripts, `.gitignore`, `.env.example`, `docker-compose.yml`, empty `README.md`, `DECISIONS.md`.
- Create `server/` and `web/` workspaces (`package.json` only for now) and run `npm install` at the root.
- **Verify:** `npm run infra:up`; `docker compose ps` shows `db` healthy and `minio` running; `docker compose logs minio-init` shows both buckets created; `curl -s -o /dev/null -w "%{http_code}" http://localhost:9000/minio/health/live` prints `200`.

### Step 1.2: Server skeleton
- Install server dependencies (section 2). Create `tsconfig.json` (strict, `module: commonjs`, `target: ES2022`, `outDir: dist`, `rootDir: .`, include `src`, `scripts`, `test`), `config.ts`, `logger.ts`, `errors.ts`, `middleware/error.ts`, `middleware/validate.ts`, `app.ts` (`createApp`), `server.ts`, `routes/health.ts`.
- Middleware order in `createApp`: `pino-http` → `helmet` → `cors` → `express.json({ limit: '100kb' })` → `cookie-parser` → rate limiters → routes under `/api/v1` → 404 handler → error handler.
- **Verify:** `npm run dev -w server` logs "listening on 4000"; `curl localhost:4000/api/v1/health` returns `{"status":"ok","db":"up"}` only after step 1.3 (before that, `db` may be "down" with status 503, which is acceptable); unknown route returns `{"error":{"code":"NOT_FOUND",…}}`.

### Step 1.3: Database
- Write the Phase 1 schema (6.1), create `server/.env` from `.env.example`, run `npx prisma migrate dev --name init` in `server/`, add `prisma.ts` exporting a singleton client.
- **Verify:** migration applies with no errors; `curl localhost:4000/api/v1/health` returns `{"status":"ok","db":"up"}`.

### Step 1.4: Storage helper and seed
- `storage.ts`: S3 client (`endpoint: S3_ENDPOINT`, `forcePathStyle: true`, region and credentials from config) with helpers `putObject(bucket, key, body, contentType)`, `objectExists`, `publicUrl(key)`, `presignGet(bucket, key, ttl, options)`, `presignPut(bucket, key, contentType, ttl)`, `deleteObject`.
- Implement `scripts/audio.ts`, `scripts/cover.ts`, `scripts/seed.ts` exactly as in section 7.
- **Verify:** `npm run db:seed` completes (allow a couple of minutes the first time) and prints 12 artists, 25 albums, 200 tracks, 2 users. Run it a **second time**: counts are identical and it reports objects skipped. `curl -sI <any previewUrl>` → `200` with `content-type: audio/mpeg` and `content-length` > 10000. `curl -s -o /dev/null -w "%{http_code}" http://localhost:9000/music-private/masters/<any trackId>.mp3` → `403`. A cover URL returns `200` and `image/svg+xml`.

### Step 1.5: Auth API
- `middleware/auth.ts` (`requireAuth`, `optionalAuth`, `requireAdmin`; extend `Express.Request` with `user?: { id: string; role: Role }`), `routes/auth.ts`, DTO helper `toUserDTO`.
- Tests (`test/auth.test.ts`, Supertest + Vitest): successful signup sets an HTTP-only cookie and returns the user without `passwordHash`; duplicate email (including different letter case) → 409; weak password → 400 `VALIDATION_ERROR`; login success; wrong password and unknown email return the identical 401 message; `/auth/me` works with the cookie and returns 401 without it; logout clears the cookie; a tampered/expired token → 401; rate limiter test with `createApp({ rateLimit: true })` shows the 11th login attempt in a minute → 429.
- Test infrastructure: `vitest.config.ts` (`fileParallelism: false`, `globalSetup: ['test/globalSetup.ts']`, `setupFiles: ['test/setupEnv.ts']`), where `globalSetup` loads `.env.test` and runs `npx prisma db push --skip-generate --accept-data-loss` against the test database (this creates it if missing); `test/helpers.ts` exports `resetDb()` (`TRUNCATE TABLE "User","Artist","Album","Track" RESTART IDENTITY CASCADE`, extended in Phase 2), `createUser()`, `loginAs()` (returns a Supertest agent with cookie), and `createCatalogFixture()` (2 artists, 3 albums, ~10 tracks with fake keys; never depends on the real seed).
- **Verify:** `npm run test -w server` is green.

### Step 1.6: Catalog and search API
- `dto.ts`, `routes/catalog.ts` (`/genres`, `/albums`, `/albums/:id`, `/tracks`, `/tracks/:id`, `/artists/:id`), `routes/search.ts`. Avoid N+1 queries: use Prisma `include`/`select` and `_count`.
- Tests (`test/catalog.test.ts`, `test/search.test.ts`): pagination metadata correct and `limit>50` → 400; genre filter; every sort option orders correctly; album detail has tracks sorted by `trackNo`; **no response contains `masterKey` or `passwordHash`** (recursively scan the JSON); unknown uuid → 404, malformed id → 400; `minPrice > maxPrice` → 400; search is case-insensitive, ranks exact > starts-with > contains, matches on artist name, empty/blank `q` → 400, filters apply to tracks and albums.
- **Verify:** `npm run test -w server` is green; against the seeded DB `curl "localhost:4000/api/v1/albums?limit=5"` returns 5 albums with `total: 25`, and `curl "localhost:4000/api/v1/search?q=neon"` returns the artist "Neon Harbor" and their albums.

### Step 1.7: Web app foundation
- Scaffold Vite + React + TypeScript, Tailwind 3 (tokens from 9.1), router with the full route table (unbuilt pages render a simple "Coming soon" placeholder only for Phase 2 routes, which are not linked yet), `lib/api.ts`, `lib/format.ts` (`formatPaise`, `formatDuration`), `lib/types.ts`, query client, theme store, layout with `NavBar`, `Toaster`, states components, Login and Signup pages, `ProtectedRoute`. Vite proxy: `/api` → `http://localhost:4000`.
- Tests (Vitest + jsdom): `formatPaise(14900)` → `₹149`, `formatPaise(1550)` → `₹15.50`, `formatDuration(65)` → `1:05`.
- **Verify:** `npm run dev` starts both; in a browser: sign up a new user, refresh (still logged in), log out, log in again as `demo@soundshelf.test`. Wrong password shows the server's message inline. `npm run build -w web` succeeds with no TypeScript errors.

### Step 1.8: Catalog pages
- Home, Search, Album and Track pages, `AlbumCard`, `TrackRow` (play button wired in step 1.9), `AlbumGrid`, genre pills, skeletons, empty/error states.
- **Verify (browser):** Home shows hero + sections with real covers; clicking a genre pill filters search; typing in search updates results after ~300 ms and the URL; album and track pages show correct data; resizing to 360 px and 1440 px shows 2 and 6 album columns respectively with no horizontal scroll.

### Step 1.9: Player
- `store/player.ts`, `Player` component, wire all `TrackRow`/"Play album" buttons, bottom padding behaviour, keyboard shortcuts, error handling (9.5).
- Tests: Vitest tests for the store with a stubbed `Audio` (play sets the queue/index, `next` at the end stops, `prev`/`next` bounds, volume persisted, null `previewUrl` skipped).
- **Verify (browser):** pressing play on a track starts audio and shows the bar; navigating between Home → Album → Search keeps audio playing without a restart; the track ends at ~30 s and the next queued track starts; pause/seek/volume work; `Space` toggles; after `close()` the bar disappears and bottom padding is removed.

### Step 1.10: Phase 1 hardening and README
- Remove dead code; make sure `npm run build` works at the root; write `README.md` (prerequisites: Node 20, Docker; setup: `cp .env.example server/.env`, `npm install`, `npm run infra:up`, `npm run db:migrate`, `npm run db:seed`, `npm run dev`; demo accounts; how to run tests; project structure).
- **Verify:** from a **fresh clone** (`git clone` into a temp folder, then follow the README exactly) everything starts and shows seeded data.

### PHASE 1 GATE (every item must pass; otherwise fix before reporting)

- [ ] `npm run test` passes at the root (server and web tests).
- [ ] `npm run build` passes at the root with zero TypeScript errors.
- [ ] Fresh-clone setup from the README works with the listed commands only.
- [ ] A new user can sign up, search for a seeded title, open its album, and preview three different tracks with no console errors.
- [ ] Preview starts in under ~500 ms locally and `GET /search?q=…` responds in under 300 ms locally (measure with `curl -w "%{time_total}"`).
- [ ] Playback continues across page navigation.
- [ ] Layout is intact at 360 px and 1440 px (no horizontal scroll, player usable).
- [ ] No API response contains `masterKey`/`passwordHash`; the private bucket returns 403 for anonymous GETs.
- [ ] `DECISIONS.md` lists every unspecified choice; `BLOCKERS.md` is empty or absent.

**After the gate: write the Phase 1 report in the format of section 11 and STOP.**

---

# PHASE 2: Commerce (cart, checkout, library, admin, hardening)

**Goal:** a logged-in listener can buy tracks/albums with a test payment and download them; an admin can publish new albums; the flow is safe under retries, failures and tampering. Start only after Phase 1's gate passed.

### Step 2.1: Schema migration
- Add the Phase 2 models (6.2), run `npx prisma migrate dev --name phase2_commerce`, update `resetDb()` to also truncate the new tables, extend the seed to clear purchase data (section 7).
- **Verify:** migration applies; `npm run db:seed` still works twice; existing tests still pass.

### Step 2.2: Ownership-aware catalog
- Apply `optionalAuth` to catalog/search/artist routes; add `owned`, `ownedTrackCount`, `inWishlist` to DTOs (anonymous → false/0). Fetch ownership with one extra query per request (`LibraryItem where userId and trackId in (...)`), not per item.
- Tests: anonymous gets `owned: false`; after a library row exists the same endpoint returns `owned: true` for that user only.
- **Verify:** tests green.

### Step 2.3: Cart API
- `routes/cart.ts` per section 8.3 (`/cart`, `/cart/items`, `/cart/items/:id`, `/cart/resolve`, `/cart/merge`) and a shared `buildCartDTO` that prices items from the DB.
- Tests: add track, add album, duplicate add idempotent, add unknown id → 404, add owned track → 409 `ALREADY_OWNED`, remove another user's cart item → 404, total equals the sum of DB prices, `/cart/resolve` ignores unknown ids, `/cart/merge` skips owned items, anonymous access to `/cart` → 401.
- **Verify:** tests green.

### Step 2.4: Payments and orders
- `payments/provider.ts`, `payments/mock.ts`, `payments/index.ts` (`getProvider`), `services/orders.ts` (`createOrderFromCart`, `markOrderPaid`), `routes/orders.ts`.
- Tests (`test/orders.test.ts`): empty cart → 400; order total equals DB prices and ignores anything the client sends; owned item in cart → 409 `CART_CHANGED`; mock success → order PAID, library rows created (album expands to every track), cart cleared; mock failure → order FAILED, cart intact, a new order can be created afterwards; **verify called twice → exactly one set of library rows and a single `paidAt`**; **two parallel verify calls (`Promise.all`) → same result, no duplicate rows and no 500**; verifying someone else's order → 404; verifying a FAILED order → 409; `GET /orders` lists only the caller's orders; receipt numbers match the format in 8.4; partial ownership: buying an album when one of its tracks is already owned succeeds and creates rows only for the missing tracks.
- **Verify:** tests green.

### Step 2.5: Library and downloads
- `routes/library.ts` per section 8.3.
- Tests: not owned → 403 `NOT_OWNED`; owned → URL returned, counter incremented, `downloadsRemaining` correct; the 6th download → 403 `DOWNLOAD_LIMIT_REACHED`; **5 parallel downloads on a fresh item never exceed the limit** (counter ends at exactly 5 when 8 requests are fired); another user cannot download; the returned URL (fetch it with `fetch` in the test) returns 200 with `content-disposition` attachment and audio bytes; the same object key without a signature returns 403; `expiresInSeconds` equals `DOWNLOAD_URL_TTL_SECONDS`. (If the fixture uses fake keys, upload a small real file to the private bucket in the test setup.)
- **Verify:** tests green.

### Step 2.6: Shopping UI
- `store/cart.ts`: for **guests** the cart lives in `localStorage` (list of `{ itemType, itemId }`) and is displayed through `POST /cart/resolve`; for **logged-in users** the server cart is the source of truth (`useCart` hook hides the difference). On login, call `POST /cart/merge` with the guest items and clear the local copy.
- Add-to-cart buttons on `TrackRow`, Album and Track pages (owned items show an "Owned" badge instead; albums with `ownedTrackCount === trackCount` also show "Owned"), cart badge in the nav, cart drawer (slide-over, focus-trapped, Esc closes), `/cart` page, `/checkout` page (order summary, "Pay now" with the mock payment panel: a card-like form with **"Pay ₹X (test)"** and **"Simulate failed payment"** buttons; when `payment.provider === 'razorpay'` load `https://checkout.razorpay.com/v1/checkout.js` and open it with `key`, `order_id` and `amount`, and in its `handler` call `/orders/:id/verify`), `/order/:id/confirmation` (success state with link to the library; on failure show the error, keep the cart, and offer "Try again").
- Guests clicking "Checkout" are sent to `/login?next=/checkout`.
- **Verify (browser):** add 2 tracks and 1 album as a guest, log in → items are merged; checkout → pay → confirmation; the cart is empty; those items now show "Owned".

### Step 2.7: Library, orders and receipts UI
- `/library` (grouped by album with a "Download" button per track and "Download all" that triggers downloads sequentially with ~500 ms spacing; shows remaining downloads; disabled with a tooltip at 0), `/orders` (list), `/orders/:id` (receipt page: receipt number, date, items, total, status; a "Print" button using `window.print()` with a print stylesheet that hides nav/player).
- Download action: call the endpoint, then set `window.location.href = url` (the `attachment` disposition prevents navigation).
- **Verify (browser):** a purchased track downloads a playable MP3 named "<Artist> - <Title>.mp3"; downloads-remaining decreases; the order appears in history; print preview looks clean.

### Step 2.8: Wishlist and artist page
- `routes/wishlist.ts`, heart toggle on `TrackRow`/`AlbumCard`/Album page (optimistic update, anonymous users are sent to login), `/wishlist` page (move-to-cart button), `/artist/:id` (bio, albums grid, popular tracks), make artist names link to it.
- Tests (server): add/remove idempotent, 404 for unknown item, wishlist list shape.
- **Verify:** tests green; heart state persists after refresh.

### Step 2.9: Admin API and panel
- `routes/admin.ts` per section 8.3 (artists, albums, tracks, uploads/sign, generate-preview) with `requireAuth` + `requireAdmin`.
- Admin UI: `/admin` (dashboard, step 2.10), `/admin/albums` (table with search, edit, delete with confirm dialog), `/admin/albums/new` and `/admin/albums/:id` (form: artist select with "Add artist" inline, title, genre, release date, price in rupees, featured, cover upload with preview; tracks table where each row has title, track number, price, master MP3 upload with progress, and a status badge "Preview ready"/"Processing"/"Missing master"). Upload flow: `POST /admin/uploads/sign` → browser `PUT` of the file to `uploadUrl` with the same `Content-Type` → save the returned `key` on the entity → for masters call `generate-preview`.
- Tests: USER and anonymous get 403/401 on every admin route; create artist/album/track happy paths; duplicate `trackNo` → 409; deleting an album with purchases → 409 `HAS_PURCHASES`; unsupported content type in sign → 400; generate-preview on a real tiny MP3 (create it in the test with `ffmpeg-static`, 3 s tone) sets `previewKey` and `durationSec` (≈3) and the preview URL is publicly fetchable; oversize master → 400.
- **Verify (browser):** log in as admin, create an artist, create an album with a cover and 2 uploaded tracks; the album appears on the Home page under "New releases" and its tracks preview correctly.

### Step 2.10: Sales dashboard
- `GET /admin/stats` per 8.5; `/admin` dashboard: three stat cards (revenue, orders, units), a 30-day revenue bar chart built with plain SVG/divs (no chart library; add `<title>` tooltips and an accessible table fallback), top-5 items table.
- Tests: with 3 paid orders at known dates and 1 pending order, totals and `daily` (length 30, zero-filled, pending excluded) are exact.
- **Verify:** tests green; after a purchase the dashboard reflects it.

### Step 2.11: Razorpay provider (optional path; mock stays default)
- `payments/razorpay.ts` and `routes/webhooks.ts` per 8.3/8.4. Registered only when `PAYMENT_PROVIDER=razorpay`.
- Tests: signature helper unit tests with a fixed key/order/payment producing a known HMAC; a tampered signature is rejected; webhook with a bad signature → 400; webhook with a valid signature for a PENDING order marks it PAID and a second delivery changes nothing. These tests call the functions directly and never contact Razorpay.
- **Verify:** tests green; with `PAYMENT_PROVIDER=mock` the app behaves exactly as before. If real test keys are supplied by the user, do a manual end-to-end test; if not, say so in the report instead of claiming it works.

### Step 2.12: Hardening
- Walk through this checklist and fix everything found: every request body/query/param has a zod schema; no route returns a Prisma row directly; all list endpoints are paginated; CORS limited to `WEB_ORIGIN`; `helmet` on; rate limits on; cookies HTTP-only; admin routes protected on **both** server and client; no secrets in the client bundle; error responses never leak stack traces; images have alt text; forms have labels; keyboard-only run through browse → cart → checkout works; toasts are announced; the UI has loading, empty and error states on every data-driven screen; `prefers-reduced-motion` honoured; 360 px and 1440 px layouts checked for every new page.
- **Verify:** all tests green; `npm audit --omit=dev` reviewed (note high/critical findings in `DECISIONS.md`, do not force-upgrade).

### Step 2.13: End-to-end tests (Playwright)
- `e2e/playwright.config.ts` (Chromium only; `webServer: { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 120000 }`), global setup that runs `npm run db:seed` and generates small fixture files (a 3-second MP3 via `ffmpeg-static`, a small PNG/SVG cover) into `e2e/fixtures/`. Install the browser: `npx playwright install chromium`.
- Specs:
  1. **purchase.spec.ts**: sign up a fresh user → search a known title → preview a track (assert the player bar shows and `audio.currentTime` advances) → add to cart → checkout → pay with the mock → confirmation → open the library → trigger a download and assert the response is audio (use `page.waitForEvent('download')` or intercept the signed URL request).
  2. **failed-payment.spec.ts**: add an item → "Simulate failed payment" → error shown → cart still has the item → pay successfully on retry.
  3. **guest-cart.spec.ts**: add items as a guest → log in → items are still in the cart; an owned track shows "Owned" and cannot be added again.
  4. **admin.spec.ts**: log in as admin → create an artist and album with cover + one track upload → the album is visible on Home; a normal user visiting `/admin` sees the 403 page.
- **Verify:** `npx playwright test` is green twice in a row from a freshly seeded database (no flaky tests; use web-first assertions, never fixed sleeps).

### Step 2.14: README and demo script
- Update `README.md` (new features, payment modes and how to enable Razorpay, test commands including e2e, troubleshooting) and add `DEMO.md`: a 5-minute script (browse → preview → buy as demo user → download → admin adds an album → dashboard).
- **Verify:** follow `DEMO.md` yourself end to end on a fresh seed; it takes under five minutes and every step works.

### PHASE 2 GATE (every item must pass)

- [ ] `npm run test` (server and web) and `npx playwright test` are green.
- [ ] `npm run build` passes with zero TypeScript errors.
- [ ] End-to-end purchase works in the browser: sign up → search → preview → add to cart → pay → library → download plays as audio.
- [ ] Failure paths behave: declined payment keeps the cart; verifying twice (and in parallel) grants once; a guest at checkout is redirected to login and the cart survives; owned items cannot be re-added.
- [ ] Master audio is unreachable without a valid signed URL; download limit and URL expiry value are enforced.
- [ ] Prices cannot be tampered with from the client (covered by tests).
- [ ] All 9 core features work: auth, browse, search, album/track pages, preview player, cart, checkout, library/downloads, admin catalog management. The P1 features (wishlist, order history/receipts, artist pages, sales dashboard) work too.
- [ ] No console errors in the browser during the demo script; layouts verified at 360 px and 1440 px.
- [ ] `DEMO.md` runs end to end in under five minutes from a fresh seed.

**After the gate: write the final report (section 11).**

---

## 10. Troubleshooting notes for the agent

| Symptom | Likely cause and fix |
| --- | --- |
| `prisma migrate dev` fails to connect | Containers not up or healthy; run `npm run infra:up` and wait for `db` to be healthy; check `DATABASE_URL` host/port |
| Cookie is not set / `me` returns 401 after login | The web app must call `/api/...` through the Vite proxy (same origin) and `fetch` must use `credentials: 'include'`; check `sameSite: 'lax'` and that you are not mixing `localhost` and `127.0.0.1` |
| Presigned URL returns `SignatureDoesNotMatch` | The URL host must equal the endpoint used to sign (`http://localhost:9000`); for PUT, the browser's `Content-Type` must match the signed one exactly |
| MinIO buckets missing | `minio-init` runs once; re-run `docker compose up minio-init` |
| ffmpeg not found | Use `require('ffmpeg-static')` (a string path); do not call a system `ffmpeg`; on Apple Silicon/Windows the package still ships a binary |
| Audio does not play | Check the preview URL opens in a browser tab (public bucket policy applied?) and that `Content-Type` is `audio/mpeg` |
| Parallel tests corrupt each other | `fileParallelism: false` in Vitest config; every test file calls `resetDb()` in `beforeEach` |
| Seed is slow | Normal on first run (about 400 ffmpeg calls); later runs skip existing objects |
| Port already in use | Stop the other process; do not change the documented ports |

---

## 11. Report format (end of each phase)

Write the report as the final message and also save it as `REPORT_PHASE_<n>.md`:

1. **Status:** PASS or FAIL for each gate checkbox, with the command or action used as evidence.
2. **What was built:** one line per step.
3. **Test results:** counts (passed/failed) for server, web and (Phase 2) e2e.
4. **Decisions:** summary of `DECISIONS.md`.
5. **Blockers / known issues:** from `BLOCKERS.md`, or "None".
6. **How to run:** the exact commands.
7. **Next:** Phase 1 report ends with "Ready for Phase 2"; the Phase 2 report ends with a list of recommended follow-ups (real licensing, full-length streaming, deployment).
