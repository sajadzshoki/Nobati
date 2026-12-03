# Nobati Deployment & Operations Guide

Last updated: 2026-12-03

## 1. Prerequisites & Toolchain

- **Node.js**: `22.x` (pinned in `.nvmrc`)
- **Database**: PostgreSQL 16+
- **Object Storage**: MinIO (S3-compatible)
- **Container Runtime**: Docker + Docker Compose v2 (see `docker-compose.yml`)
- **Mobile Build**: JDK 21 + Android SDK (compileSdk/targetSdk 36) + Gradle wrapper (`frontend/android/gradlew`)

## 2. Environment Variables

### Backend (`backend/.env` / production secrets manager)

| Variable | Required | Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` |
| `PORT` / `HOST` | Yes | `3333` / `0.0.0.0` |
| `APP_KEY` | Yes | 32+ random chars (`node ace generate:key`) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_DATABASE` | Yes | PostgreSQL connection |
| `CORS_ORIGINS` | Yes | Comma-separated exact HTTPS origins (`https://app.nobati.ir`, Capacitor `https://localhost`, `capacitor://localhost`) |
| `AUTH_COOKIE_DOMAIN`, `AUTH_COOKIE_SAMESITE`, `AUTH_COOKIE_SECURE` | Yes | Set `AUTH_COOKIE_SECURE=true`; use `SameSite=Lax` when web & API share a root domain, or `SameSite=None` for cross-site origins |
| `SMS_DRIVER`, `KAVENEGAR_API_KEY`, `KAVENEGAR_SENDER`, `KAVENEGAR_TEMPLATE` | Yes | Production refuses `SMS_DRIVER=fake` |
| `ZARINPAL_DRIVER`, `ZARINPAL_MERCHANT_ID`, `ZARINPAL_CALLBACK_URL`, `ZARINPAL_SANDBOX` | Yes | Production refuses `ZARINPAL_DRIVER=fake`; use exact 36-char merchant UUID & `ZARINPAL_SANDBOX=false` |
| `MINIO_DRIVER`, `MINIO_ENDPOINT`, `MINIO_PORT`, `MINIO_USE_SSL`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET`, `MINIO_PUBLIC_BASE_URL` | Yes | Production refuses `MINIO_DRIVER=fake` |
| `SYSTEM_ADMIN_PHONES` | Optional | Comma-separated bootstrap `super_admin` phone numbers |
| `MOBILE_DEEP_LINK_BASE` | Yes | `nobati://payments/return` |

### Frontend (`frontend/.env`)

| Variable | Required | Notes |
| --- | --- | --- |
| `NUXT_PUBLIC_API_MODE` | Yes | `api` (production build guard blocks `mock` unless `ALLOW_MOCK_BUILD=1`) |
| `NUXT_PUBLIC_API_BASE_URL` | Yes | Public HTTPS API base URL (e.g. `https://api.nobati.ir`) |
| `CAPACITOR_BUILD` | Mobile only | `1` during `npm run generate:mobile` / `npx cap sync` |

## 3. Docker Compose Production Stack

```bash
# Build & start postgres, minio, api, worker, and web
docker compose up -d --build

# Run database migrations (and optionally initial seed)
docker compose exec api node ace migration:run --force
```

### Health & Readiness Probes

- **Liveness**: `GET /health` -> `200 { status: "ok", service: "nobati-back" }` (no DB calls)
- **Readiness**: `GET /ready` -> `200 { status: "ready", checks: { database: "ok", storage: "ok" } }` or `503` if PostgreSQL or MinIO is unreachable
- **Web SSR**: `GET /` on port `3000` (all responses emit `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy`)

### Background Worker (`worker` service)

The `worker` container runs `node ace jobs:process --watch` every 60 seconds using PostgreSQL row locks (`FOR UPDATE SKIP LOCKED`) to:

1. Expire stale pending payment holds (`hold_expires_at < NOW()`).
2. Schedule and dispatch booking reminders.
3. Reconcile unresolved Zarinpal payment inquiries.

### Correlation & Incident Alerting

- Every API response returns `X-Request-Id` (preserving client-supplied `X-Request-Id` when present).
- Late gateway captures on already-expired holds transition payment to `needs_refund` and emit `[ALERT:NEEDS_REFUND]` JSON logs for immediate ops triage in `/admin/payments` and `/admin/reports`.

## 4. Database Migrations & Backups

- **Migrations**: Always run `node ace migration:run --force` before rolling out a new API image.
- **Daily Backups**: Schedule automated `pg_dump --format=custom` snapshots + MinIO bucket replication to off-site encrypted storage, and test restore drills monthly.
- **CSV Exports**: Admin CSV exports (`/admin/reports/export` & `/admin/reports`) sanitize leading `=`, `+`, `-`, `@`, `\t`, `\r` characters to prevent spreadsheet formula injection.

## 5. Android Mobile Release Build

See `docs/RELEASE_CHECKLIST.md` for store signing, Play App Signing / Cafe Bazaar / Myket requirements, and pre-release QA gates.

```bash
cd frontend
NUXT_PUBLIC_API_MODE=api NUXT_PUBLIC_API_BASE_URL=https://api.nobati.ir npm run cap:sync
cd android
NOBATI_KEYSTORE_PATH=/path/to/nobati.jks \
NOBATI_KEYSTORE_PASSWORD=... \
NOBATI_KEY_ALIAS=... \
NOBATI_KEY_PASSWORD=... \
./gradlew bundleRelease assembleRelease
```

## 6. CI Workflow

Copy `docs/ci-workflow.yml` to `.github/workflows/ci.yml` with a token holding GitHub `workflows` permission to enable automated lint, typecheck, unit/functional tests, and production builds on pull requests.
