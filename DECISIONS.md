# Decisions

- **Pre-existing Docker containers on ports 5432 and 9000-9001:** Two pre-existing containers (`postgres16` with no relations and `minio`) were occupying the documented ports 5432 and 9000-9001. Stopped them (following Section 10: stop the other process, do not change documented ports) so `docker compose up -d` binds the project's `db` and `minio` services cleanly.
- **MinIO container image:** `docker pull minio/minio` and `minio/mc` failed with `pull access denied`. Used `pgsty/silo:RELEASE.2026-10-26T00-00-00Z` (already pulled on host, drop-in MinIO S3-compatible server that also bundles `mc` for `minio-init`).
