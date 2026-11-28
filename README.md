# Soundshelf

Digital music store prototype where listeners discover, preview (30-second MP3 clips), and browse tracks and albums.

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

5. Seed the catalog (12 artists, 25 albums, 200 tracks with SVG covers, 40s private masters, 30s public previews, and 2 demo accounts):
   ```bash
   npm run db:seed
   ```

6. Start the API (`http://localhost:4000`) and web app (`http://localhost:5173`):
   ```bash
   npm run dev
   ```

## Demo Accounts

- **Listener (`USER`):** `demo@soundshelf.test` / `Demo@12345`
- **Admin (`ADMIN`):** `admin@soundshelf.test` / `Admin@12345`

## Running Tests & Builds

Create `server/.env.test` (copy `.env.example`, set `NODE_ENV=test` and `DATABASE_URL=postgresql://musicstore:musicstore@localhost:5432/musicstore_test?schema=public`), then run:

```bash
npm run test
npm run build
```

## Ports

- Web app: `http://localhost:5173`
- API: `http://localhost:4000` (proxied at `/api` by Vite in development)
- PostgreSQL: `localhost:5432`
- S3 API (MinIO/Silo): `http://localhost:9000` (Console: `http://localhost:9001`)

## Project Structure

```text
soundshelf/
├─ package.json            # npm workspaces root ("server", "web")
├─ docker-compose.yml      # PostgreSQL 16, S3 storage, bucket init
├─ .env.example            # template for server/.env
├─ DECISIONS.md            # implementation choices
├─ server/                 # Express + TypeScript + Prisma API
│  ├─ prisma/              # schema & migrations
│  ├─ scripts/             # seed.ts, audio.ts (ffmpeg-static), cover.ts
│  ├─ src/                 # routes, middleware, dto, storage, config
│  └─ test/                # Vitest + Supertest integration tests
└─ web/                    # React + Vite + Tailwind + Zustand + TanStack Query
   └─ src/                 # pages, components, store, hooks, lib
```
