# Decisions

- **Pre-existing Docker containers on ports 5432 and 9000-9001:** Two pre-existing containers (`postgres16` with no relations and `minio`) were occupying the documented ports 5432 and 9000-9001. Stopped them (following Section 10: stop the other process, do not change documented ports) so `docker compose up -d` binds the project's `db` and `minio` services cleanly.
- **MinIO container image:** `docker pull minio/minio` and `minio/mc` failed with `pull access denied`. Used `pgsty/silo:RELEASE.2026-10-26T00-00-00Z` (already pulled on host, drop-in MinIO S3-compatible server that also bundles `mc` for `minio-init`).
- **Deterministic UUIDs in `seed.ts`:** Seeded artists, albums, tracks, and demo users use deterministic UUIDv4-formatted IDs derived from SHA-256 tags so re-running `npm run db:seed` recreates identical keys (`covers/<albumId>.svg`, `previews/<trackId>.mp3`, `masters/<trackId>.mp3`) and skips existing MinIO objects as required.
