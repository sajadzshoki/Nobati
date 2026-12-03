# 07 — Production & Deployment Audit

This audit assesses production readiness across build pipelines, environment configuration, Docker/orchestration, background workers, storage, logging/observability, CORS/proxy architecture, and Git hygiene.

## 1. Infrastructure & Deployment Findings

### `OPS-01` — No Background Worker/Scheduler Deployed for `jobs:process` (Hold Expiry & Slot Release)
- **Category**: Background Jobs / Operational Reliability
- **Severity**: **HIGH**
- **Affected Module**: `backend/commands/process_jobs.ts`
- **Description**: Expired online-payment booking holds (`pendingHoldMinutes = 15`) are only released when `node ace jobs:process` is manually executed. There is no in-process scheduler, BullMQ/Redis queue, cron definition, systemd timer, or Kubernetes CronJob in the repository.
- **Why it matters**: In production, abandoned checkout sessions will permanently lock time slots (showing slots as unavailable even after the 15-minute hold expires, until a user hits `callback` or manual CLI runs).
- **Expected behavior**: Automated execution every 30–60 seconds with `FOR UPDATE SKIP LOCKED` (`DB-06`) and alerting on failure.
- **Current behavior**: Manual one-shot Ace command only.
- **Recommended fix**: Deploy a dedicated worker/cron container running `node ace jobs:process` every minute (with `skipLocked()`) alongside health/heartbeat monitoring.
- **Verification method**: Create an unpaid online booking, wait past `holdExpiresAt`, and verify the slot automatically becomes available again within 60s without manual intervention.

### `OPS-02` — Complete Absence of Containerization, CI/CD, & Deployment Configs
- **Category**: DevOps / Release Engineering
- **Severity**: **HIGH**
- **Affected Module**: Root repository, `backend/`, `frontend/`
- **Description**: The repository has **zero** `Dockerfile`, `docker-compose.yml`, `.github/workflows/*`, `Procfile`, Nginx/Caddy reverse-proxy configs, or production runbooks. Only `.env.example` files exist.
- **Why it matters**: Without reproducible builds, automated migration steps (`node ace migration:run --force`), and CI gates (`lint`, `typecheck`, `test`, `build`), deployments rely on manual ad-hoc steps—which already allowed broken TypeScript builds (`FE-09`) and Prettier/ESLint failures to land on `master`.
- **Recommended fix**: Add `Dockerfile`s for `backend` and `frontend`, a `docker-compose.yml` (Postgres + MinIO + backend + frontend + jobs worker) for staging verification, and `.github/workflows/ci.yml`.
- **Verification method**: Clean `docker compose up --build` boots backend + frontend + Postgres + MinIO and passes `/health`.

### `OPS-03` — Frontend Default `apiMode: 'mock'` & Missing Same-Origin `/api` Proxy
- **Category**: Runtime Config / Production Safety
- **Severity**: **MEDIUM**
- **Affected Module**: `frontend/nuxt.config.ts:69-87`, `frontend/.env.example`
- **Description**: `nuxt.config.ts` defaults `NUXT_PUBLIC_API_MODE` to `'mock'`. If a production deployment forgets to set `NUXT_PUBLIC_API_MODE=api` at build/runtime (especially for `nuxt generate` static Capacitor builds where `runtimeConfig.public` values are baked in at build time!), the app silently ships with fake mock data and hardcoded `1234` OTP! Also, `runtimeConfig.apiInternalBaseUrl` documents a Nitro `/api` proxy that does not exist, forcing cross-origin requests from browsers.
- **Recommended fix**: Fail or warn loudly in `CAPACITOR_BUILD=1` / `NODE_ENV=production` if `NUXT_PUBLIC_API_MODE !== 'api'` or `NUXT_PUBLIC_API_BASE_URL` points to `127.0.0.1`/`localhost`; either implement Nitro `/api` proxy or remove dead `apiInternalBaseUrl` config.
- **Verification method**: Run `CAPACITOR_BUILD=1 npm run generate:mobile` without `NUXT_PUBLIC_API_MODE=api` and verify build fails fast with clear error.

### `OPS-04` — Missing Production Health Readiness Check (DB/Storage), Structured Logging, & Error Monitoring
- **Category**: Observability & Operations
- **Severity**: **MEDIUM**
- **Affected Module**: `backend/start/routes.ts:26`, `backend/config/logger.ts`, `frontend/`
- **Description**:
  1. `GET /health` returns `{ status: 'ok', service: 'nobati-api' }` statically without testing PostgreSQL connectivity or MinIO reachability (cannot serve as a Kubernetes/load-balancer readiness probe).
  2. Neither backend nor frontend integrates error tracking (e.g., Sentry/GlitchTip), request correlation IDs across services, or payment failure/refund (`needs_refund`) operational alerts. Notice `PaymentService.verify` explicitly flags `needs_refund` for "ops must refund manually", yet there is **zero ops dashboard or alert hook** when `needs_refund` occurs!
- **Recommended fix**: Split `/health` (liveness) and `/ready` (checks `SELECT 1` on Postgres + MinIO connectivity); configure JSON structured logging with request IDs; add webhook/alerting + admin ops endpoint for `needs_refund` payments.
- **Verification method**: Stop Postgres and verify `/ready` returns `503`; trigger `needs_refund` in test and verify structured log/alert event emits.

### `OPS-05` — MinIO Bucket Policy, Backup Strategy, & Single-Origin Media Serving Undocumented
- **Category**: Storage Operations
- **Severity**: **MEDIUM**
- **Affected Module**: `backend/app/services/storage/minio_storage.ts`, `backend/start/env.ts`
- **Description**: `MinioObjectStorage` uploads avatars to `MINIO_BUCKET` and constructs public URLs using `MINIO_PUBLIC_URL`, without setting bucket read policies or CDN/proxy routing (`BE-09`), and without automated DB/MinIO backup scripts or retention policies.
- **Recommended fix**: Provision bucket read-only policy (`s3:GetObject` on `avatars/*` only, or proxy via Nginx `/media/`), document TLS termination for `MINIO_PUBLIC_URL`, and establish automated PostgreSQL + MinIO backup/restore procedures.
- **Verification method**: Upload avatar against live MinIO and verify `curl -I <returned_url>` returns `200 OK` over HTTPS with `image/*` content type.

### `OPS-06` — Git Repository Hygiene: Tracked Logs, XML Dumps, & Legacy Workspace File
- **Category**: Git & Source Control Health
- **Severity**: **LOW**
- **Exact File & Line**: `backend/.dev-server.out.log` (414 KB), `backend/.dev-server.err.log`, `backend/server_out.log`, `backend/server_err.log`, `backend/vaqtino.code-workspace`, `frontend/android-run-report.json`, `frontend/android-ui*.xml`
- **Description**: Runtime server logs, UIAutomator XML screen dumps, and a legacy `vaqtino.code-workspace` file are committed directly to Git. Also, the entire history consists of a single squashed commit (`a772d8b name change from watino to nobati`).
- **Recommended fix**: Untrack logs/XML dumps (`git rm --cached`), add `*.log`, `android-ui*.xml`, `android-run-report.json` to `.gitignore`, and rename/remove `vaqtino.code-workspace`.
- **Verification method**: `git status` clean and `git ls-files '*.log' '*.xml'` excludes runtime dumps.
