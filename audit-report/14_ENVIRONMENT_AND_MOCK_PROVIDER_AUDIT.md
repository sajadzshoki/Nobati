# 14 — Environment Modes & Mock Provider Abstraction Audit

This audit evaluates development vs. production environment switching, provider abstraction (OTP/SMS, Payment, Object Storage), fail-safe guards, and configuration completeness across `backend/` and `frontend/`.

---

## 1. Current Provider & Mode Architecture

| Subsystem | Abstraction Layer | Dev / Mock Driver | Prod Driver | Selection Logic & Exact File |
|---|---|---|---|---|
| **Backend Runtime Mode** | `NODE_ENV` | `development` / `test` | `production` | `backend/start/env.ts:18` |
| **Backend OTP / SMS** | `SmsProvider` (`sendOtp`) | `FakeSmsProvider` (in-memory array) + `FAKE_OTP_CODE` | `KavenegarSmsProvider` (`verify/lookup.json` or `sms/send.json`) | `backend/app/services/sms/sms_factory.ts:7-18`, `backend/app/services/auth/auth_service.ts:156-168` |
| **Backend Payment** | `PaymentGateway` (`requestPayment`, `verifyPayment`, `refundPayment`) | `FakeZarinpalGateway` (in-memory `Map` + `/payments/zarinpal/fake-checkout` HTML UI) | `ZarinpalGateway` (REST v4 Live or Sandbox) | `backend/app/services/payments/zarinpal_gateway.ts:247-257`, `backend/app/controllers/payments_controller.ts:68-109` |
| **Backend Object Storage** | `ObjectStorage` (`upload`, `delete`, `publicUrl`, `read`) | `FakeObjectStorage` (in-memory `Map` + `GET /media/*`) | `MinioObjectStorage` | `backend/app/services/storage/object_storage.ts:70-79` |
| **Frontend Data Source** | `AppServices` factory | `Mock*Service` (in-browser + cookies) + `NUXT_PUBLIC_MOCK_OTP_CODE` | `Api*Service` (`ApiHttpClient` -> backend) | `frontend/app/services/index.ts:85-130`, `frontend/nuxt.config.ts:69-87` |

---

## 2. Critical Environment & Fail-Safe Findings

### `ENV-01` — Silent Fallback to Fake SMS, Fake Payment Gateway, & Fake Storage in Production (`CRITICAL`)
- **Affected Files**:
  - `backend/app/services/sms/sms_factory.ts:7`
  - `backend/app/services/payments/zarinpal_gateway.ts:248`
  - `backend/app/services/storage/object_storage.ts:72`
- **Current Behavior**:
  - `getSmsProvider()`: `if (app.inTest || env.get('SMS_DRIVER') === 'fake' || !env.get('KAVENEGAR_API_KEY'))` -> activates **`FakeSmsProvider` even when `NODE_ENV=production`**!
  - `getPaymentGateway()`: `if (app.inTest || env.get('ZARINPAL_DRIVER') === 'fake' || !env.get('ZARINPAL_MERCHANT_ID'))` -> activates **`FakeZarinpalGateway` even when `NODE_ENV=production`**!
  - `getObjectStorage()`: `if (app.inTest || !driver || driver === 'fake')` -> activates **`FakeObjectStorage` even when `NODE_ENV=production`**!
- **Why It Matters**: A single missing env var (`ZARINPAL_MERCHANT_ID`, `KAVENEGAR_API_KEY`, `MINIO_DRIVER`) or misconfigured `*_DRIVER=fake` in production will **silently accept fake payments as `paid`**, silently drop real OTP SMSs, or store avatars in volatile RAM (`127.0.0.1:3333/media/...`)!
- **Expected Behavior**: When `NODE_ENV === 'production'`:
  1. Require `SMS_DRIVER=kavenegar` + non-empty `KAVENEGAR_API_KEY`, `ZARINPAL_DRIVER=zarinpal` + `ZARINPAL_MERCHANT_ID` + `ZARINPAL_SANDBOX=false`, `MINIO_DRIVER=minio` + MinIO credentials, `CORS_ORIGINS`, and `FRONTEND_URL`.
  2. Fail startup immediately (boot-time validation in `start/env.ts` or provider factory) if any production secret is missing or any `*_DRIVER=fake` is set!

### `ENV-02` — Fake Zarinpal Endpoint & `/media/*` Route Exposure Controls (`HIGH`)
- **Affected Files**: `backend/app/controllers/payments_controller.ts:69-109`, `backend/app/controllers/media_controller.ts`, `backend/start/routes.ts:35, 60-61`
- **Current Behavior**:
  - `fakeCheckout` checks `env.get('ZARINPAL_DRIVER') !== 'fake' && !app.inTest` — it does **not** check `NODE_ENV === 'production'`. If `ZARINPAL_DRIVER=fake` is accidentally set in prod, `/payments/zarinpal/fake-checkout` becomes live (with reflected XSS `SEC-03`).
  - `GET /media/*` is always registered in `routes.ts:35` regardless of `NODE_ENV`.
- **Expected Behavior**: Explicitly reject `fakeCheckout` and `/media/*` with `404` when `NODE_ENV === 'production'`, and guard `ZARINPAL_SANDBOX=true` from silent production use unless explicitly intended for staging.

### `ENV-03` — Frontend Defaults to `apiMode: 'mock'` & Allows Silent Mock Activation (`HIGH`)
- **Affected Files**: `frontend/nuxt.config.ts:69-87`, `frontend/app/pages/login/index.vue:14, 71-96`, `frontend/app/pages/login/otp.vue:13, 146-158`, `frontend/app/pages/dev/design.vue`
- **Current Behavior**:
  - `nuxt.config.ts` defaults `NUXT_PUBLIC_API_MODE` to `'mock'`.
  - In static mobile builds (`npm run generate:mobile`), `runtimeConfig.public` is baked into the bundle at build time; forgetting `NUXT_PUBLIC_API_MODE=api` ships an app with mock data and dev OTP helpers (`09111111111`, `1234` autofill).
  - `/dev/design` relies on `import.meta.dev` (good for prod build, `404`), but `apiMode === 'mock'` is NOT blocked in production builds (`NODE_ENV=production` / `CAPACITOR_BUILD=1`).
- **Expected Behavior**:
  - Enforce build-time assertion in `nuxt.config.ts`: when `CAPACITOR_BUILD=1` or `NODE_ENV === 'production'` (unless an explicit `ALLOW_MOCK_BUILD=1` override is set for preview demos), fail the build if `NUXT_PUBLIC_API_MODE !== 'api'` or `NUXT_PUBLIC_API_BASE_URL` uses `localhost`/`127.0.0.1`/`http://`.
  - Render an unmistakable persistent "حالت توسعه / آزمایشی" indicator banner when `NODE_ENV !== 'production'` or `SMS_DRIVER=fake` / `ZARINPAL_SANDBOX=true` (while never exposing secrets).

### `ENV-04` — Mock Payment & OTP Development Experience Gaps (`MEDIUM`)
- **Affected Files**: `backend/app/services/payments/zarinpal_gateway.ts:36-93`, `backend/app/services/payments/payment_service.ts:362-366`, `backend/app/services/auth/auth_service.ts:156-168`, `frontend/app/pages/booking/index.vue`
- **Evaluated Capabilities**:
  - **Mock OTP**: Deterministic `FAKE_OTP_CODE` (`1234`) works cleanly when `SMS_DRIVER=fake` and `NODE_ENV ∈ {development, test}` (`AuthService.allowDevFakeOtp()`). **Gap**: When `FAKE_OTP_CODE` is unset and `SMS_DRIVER=fake`, `FakeSmsProvider` stores the random OTP only in memory (`sent[]`) with no dev-only console log or dev helper, making manual random-OTP testing impossible without setting `FAKE_OTP_CODE`.
  - **Mock Payment**: `FakeZarinpalGateway` serves `fake-checkout` with "پرداخت موفق" (`Status=OK`) and "انصراف از پرداخت" (`Status=NOK`), **but**:
    1. `FakeZarinpalGateway.authorities` is an in-memory `Map` — restarting the backend between `initiate` and `verify` loses the authority and fails verification.
    2. `FakeZarinpalGateway` lacks a button/mode to simulate **gateway verify failure** (e.g. `Status=OK` on redirect followed by gateway `verifyPayment` returning `{ ok: false }`) or **timeout/delayed capture (`needs_refund`)** directly from the dev checkout page.
    3. `PaymentService.paymentUrlFor(existing)` (`payment_service.ts:362-366`) returns `${callbackUrl}?Authority=...&Status=OK` on retry instead of `/payments/zarinpal/fake-checkout` (`BE-07`).

### `ENV-05` — Unused / Misaligned Configuration Variables (`MEDIUM`)
- **Affected Files**: `backend/.env.example`, `backend/start/env.ts`, `frontend/nuxt.config.ts`
- **Current Behavior**:
  - `AUTH_MODE=dual` in `backend/.env.example` & `start/env.ts` has zero implementation in `AuthController` or `config/auth.ts` (`SEC-06`).
  - `frontend/nuxt.config.ts` defines `apiInternalBaseUrl` (`NUXT_API_INTERNAL_BASE_URL`) for a Nitro `/api` proxy that does not exist (`TD-02`).

---

## 3. Complete Environment Variable Matrix (Dev vs. Production)

### Backend (`backend/.env`)

| Variable | Development (Mock Providers) | Staging / Sandbox | Production (Fail-Closed) |
|---|---|---|---|
| `NODE_ENV` | `development` | `production` or `development` | `production` (required) |
| `PORT` / `HOST` | `3333` / `0.0.0.0` | `3333` / `0.0.0.0` | `3333` / `0.0.0.0` |
| `APP_KEY` | Non-empty dev key | Unique 32+ char secret | Unique 32+ char secret (required) |
| `TZ` | `Asia/Tehran` | `Asia/Tehran` | `Asia/Tehran` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_DATABASE` | Local PostgreSQL | Managed PostgreSQL | Managed PostgreSQL + TLS (required) |
| `SMS_DRIVER` | `fake` | `kavenegar` (or `fake` in dev) | `kavenegar` (must reject `fake`) |
| `FAKE_OTP_CODE` | `1234` (optional) | Unset | **MUST BE UNSET** (ignored by `AuthService`) |
| `KAVENEGAR_API_KEY`, `KAVENEGAR_SENDER`, `KAVENEGAR_TEMPLATE` | Empty | Kavenegar test/template | Valid Kavenegar key + verified template (required) |
| `ZARINPAL_DRIVER` | `fake` | `zarinpal` | `zarinpal` (must reject `fake`) |
| `ZARINPAL_SANDBOX` | `true` | `true` | `false` (required live gateway) |
| `ZARINPAL_MERCHANT_ID` | Empty | Sandbox Merchant UUID | Production Merchant UUID (required) |
| `ZARINPAL_CALLBACK_URL` | `http://127.0.0.1:3333/payments/zarinpal/callback` | `https://api-staging.../payments/zarinpal/callback` | `https://api.nobati.../payments/zarinpal/callback` (HTTPS required) |
| `MINIO_DRIVER` | `fake` (or `minio`) | `minio` | `minio` (must reject `fake`) |
| `MINIO_ENDPOINT`, `MINIO_PORT`, `MINIO_USE_SSL`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET`, `MINIO_PUBLIC_URL` | Optional if `fake` | Staging MinIO/S3 | Production MinIO/S3 over HTTPS (required) |
| `FRONTEND_URL` | `http://localhost:3000` | `https://staging.nobati...` | `https://nobati...` (HTTPS required) |
| `APP_DEEP_LINK_BASE` | `nobati://` | `nobati://` | `nobati://` |
| `CORS_ORIGINS` | `http://localhost:3000,capacitor://localhost,...` | Explicit origins | Strict explicit origins (never empty / `*`, `SEC-04`) |
| `AUTH_MODE` | `bearer` / `dual` | `dual` | `dual` (`HttpOnly` cookie web + Bearer native, `SEC-06`) |
| `SYSTEM_ADMIN_PHONES` | Optional dev admin mobile | Bootstrap admin mobiles | Bootstrap/empty (prefer `users.is_system_admin` in DB) |

### Frontend (`frontend/.env`)

| Variable | Dev (In-Browser Mock) | Dev (Against Local Backend) | Production Web / Mobile Build |
|---|---|---|---|
| `NUXT_PUBLIC_API_MODE` | `mock` | `api` | `api` (must fail prod/Capacitor build otherwise) |
| `NUXT_PUBLIC_API_BASE_URL` | Unused | `http://127.0.0.1:3333` (Android emu: `http://10.0.2.2:3333`) | `https://api.nobati...` (HTTPS required) |
| `NUXT_PUBLIC_MOCK_OTP_CODE` | `1234` | Unused | Unset |
| `NUXT_PUBLIC_PAYMENT_RETURN_PATH` | `/payments/return` | `/payments/return` | `/payments/return` |
| `NUXT_PUBLIC_APP_DEEP_LINK_SCHEME` | `nobati` | `nobati` | `nobati` |
| `CAPACITOR_BUILD` | Unset | Unset (web) / `1` (mobile build) | `1` for Android/iOS static export |
| `CAPACITOR_DEV_HTTP` | Unset | `1` only for emulator HTTP dev | **MUST BE UNSET** (`capacitor.config.ts`) |

---

## 4. Environment & Provider Verification Matrix (Mandatory V1)

| Requirement | Status | Affected Files | Required Changes / Endpoints / DB | Priority | Acceptance Criteria & Required Tests |
|---|---|---|---|---|---|
| **Fail-Closed Prod Provider Guards (`ENV-01`, `ENV-02`)** | **BROKEN** (Silent Mock Fallback) | `backend/start/env.ts`, `sms_factory.ts`, `zarinpal_gateway.ts`, `object_storage.ts`, `payments_controller.ts`, `media_controller.ts` | Boot-time assertion rejecting `*_DRIVER=fake` or missing live creds in `NODE_ENV=production`; return `404` on `/payments/zarinpal/fake-checkout` & `/media/*` in prod | `P0` | Server crashes at boot if `NODE_ENV=production` & any provider is fake/unconfigured; prod routes return `404` for fake endpoints. **Tests**: Automated boot-failure & HTTP `404` functional tests. |
| **Frontend Prod Build Guard & Dev Banner (`ENV-03`)** | **MISSING** | `frontend/nuxt.config.ts`, `frontend/app/layouts/default.vue` | Fail `CAPACITOR_BUILD=1` / prod build if `NUXT_PUBLIC_API_MODE !== 'api'` or HTTP/localhost `apiBaseUrl`; add visible dev-mode banner | `P0` | `CAPACITOR_BUILD=1` with `mock` mode aborts build; dev/mock shows clear banner. **Tests**: Build script CI check + Vitest banner render test. |
| **Mock Provider Dev Parity (`ENV-04`)** | **PARTIAL** | `zarinpal_gateway.ts`, `payments_controller.ts`, `payment_service.ts`, `sms_provider.ts` | Persist dev fake-checkout authorities (DB table or tmp store), add `verify-fail` & `needs_refund` dev buttons, fix `paymentUrlFor` retry URL, log dev OTP if `FAKE_OTP_CODE` unset | `P1` | Dev simulates `OK`, `NOK`, `verify-fail`, and `needs_refund` without real SMS/money. **Tests**: Backend functional tests for all 4 dev payment outcomes. |
