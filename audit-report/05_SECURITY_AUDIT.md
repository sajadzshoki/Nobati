# 05 — Security Audit

This audit evaluates authentication, authorization, session/token storage, input validation, payment integrity, CORS/headers, object storage, mobile native configuration, and dependency vulnerabilities across `backend/` and `frontend/`.
**Constraint Note**: Only static code review, configuration analysis, and non-destructive dependency audits (`npm audit`) were performed. Live penetration testing and external system probing were not executed.

## 1. Security Findings Summary

| Severity | Count | Finding IDs |
|---|---|---|
| **CRITICAL** | 2 | `SEC-01`, `SEC-02` |
| **HIGH** | 5 | `SEC-03`, `SEC-04`, `SEC-05`, `SEC-06`, `SEC-07` |
| **MEDIUM** | 5 | `SEC-08`, `SEC-09`, `SEC-10`, `SEC-11`, `SEC-12` |
| **LOW** | 2 | `SEC-13`, `SEC-14` |
| **INFORMATIONAL** | 1 | `SEC-15` |

---

## 2. Detailed Security Findings

### `SEC-01` — Non-Atomic OTP Verification Allows Concurrent Replay & Brute-Force Bypass
- **Category**: Authentication / Race Condition
- **Severity**: **CRITICAL**
- **Affected Module**: OTP Authentication (`POST /auth/verify-otp`)
- **Exact File & Line**: `backend/app/services/auth/auth_service.ts:52-104`
- **Description**: `verifyOtp()` fetches `OtpChallenge`, checks `consumedAt` and `attempts < maxAttempts` in JS memory, verifies the HMAC hash, and then separately calls `challenge.attempts += 1; await challenge.save()` or `challenge.consumedAt = DateTime.now(); await challenge.save()` **without a DB transaction, row lock (`FOR UPDATE`), or atomic conditional `UPDATE ... WHERE consumed_at IS NULL`**.
- **Why it matters**: (1) An attacker sending parallel requests with guesses bypasses `maxAttempts = 5` (all parallel requests read `attempts = 0` before any writes increment it); (2) parallel requests with a valid 4-digit OTP can consume the same challenge multiple times and mint multiple sessions.
- **Expected behavior**: Wrap `verifyOtp()` in `db.transaction` with `.forUpdate()` on the `otp_challenges` row (or atomic `UPDATE ... SET consumed_at = NOW() WHERE request_id = ? AND consumed_at IS NULL AND expires_at > NOW() AND attempts < max_attempts`).
- **Current behavior**: Unsynchronized read-check-write on `OtpChallenge`.
- **Recommended fix**: Lock the `OtpChallenge` row with `.forUpdate()` inside `db.transaction`; atomically increment `attempts` on mismatch or set `consumedAt` on match before minting the access token.
- **Verification method**: Fire 10 concurrent `verify-otp` requests with the valid OTP (must succeed exactly once) and 10 concurrent invalid guesses (attempts must cap strictly at `maxAttempts = 5`).

### `SEC-02` — Payment Initiation Global `idempotencyKey` IDOR & Missing Pre-Payment Guards
- **Category**: Authorization / Broken Object Level Authorization (IDOR) / Payment Integrity
- **Severity**: **CRITICAL**
- **Affected Module**: Payment Initiation (`POST /payments/zarinpal/request`)
- **Exact File & Line**: `backend/app/services/payments/payment_service.ts:31-51`
- **Description**:
  1. `initiate()` executes `Payment.findBy('idempotency_key', idempotencyKey)` **before** checking `userId` or `bookingId` ownership! If User B submits an `idempotencyKey` previously used by User A (for example, predictable keys or brute-forced strings), `initiate()` returns User A's `Payment` DTO (`id`, `bookingId`, `amount`, `authority`, `refId`, `paymentUrl`).
  2. `initiate()` never verifies `booking.status === 'pending'`, `booking.paymentStatus !== 'paid'`, `!holdExpired` (`booking.holdExpiresAt > now`), `booking.priceToman > 0`, or locks the `booking` row against parallel `initiate` calls with different keys.
- **Why it matters**: Allows cross-user payment data disclosure (IDOR), initiating payments on already-cancelled/expired/completed bookings, or creating multiple active Zarinpal authorities for a single booking.
- **Expected behavior**: Scope idempotency lookup strictly by `(userId, idempotencyKey)` (`DB-01`), reject mismatched `bookingId`, lock `Booking` with `.forUpdate()`, and assert `booking.status === 'pending'`, `booking.paymentStatus === 'pending'`, unexpired `holdExpiresAt`, and `priceToman > 0`.
- **Current behavior**: Global `idempotency_key` lookup leaks across users; cancelled/expired bookings can initiate payments.
- **Recommended fix**: Query `Payment.query().where('user_id', userId).where('idempotency_key', idempotencyKey).first()`; reject if `existing.bookingId !== bookingId`; wrap initiation checks inside `db.transaction` with `Booking` `.forUpdate()`.
- **Verification method**: Functional test where User B calls `POST /payments/zarinpal/request` with User A's `idempotencyKey` (must NOT return User A's payment); test initiating payment on a cancelled/expired booking (must fail with `409`/`422`).

### `SEC-03` — Reflected XSS in Fake Zarinpal Checkout Endpoint
- **Category**: Injection / Cross-Site Scripting (XSS)
- **Severity**: **HIGH**
- **Affected Module**: Fake Payment Gateway UI (`GET /payments/zarinpal/fake-checkout`)
- **Exact File & Line**: `backend/app/controllers/payments_controller.ts:74-98`
- **Description**: `fakeCheckout` reads `Authority` from query parameters and interpolates it raw into an HTML response: `<p class="meta">...Authority: ${authority}</p>`. (`amount` is coerced via `Number(amount)`, so `Authority` is the raw XSS sink.)
- **Why it matters**: If any staging, QA, or misconfigured environment leaves `ZARINPAL_DRIVER=fake`, an attacker can craft a link executing arbitrary JavaScript on the backend API origin.
- **Expected behavior**: HTML-escape `authority` (and never enable `fakeCheckout` in `NODE_ENV=production`).
- **Current behavior**: Raw unescaped string interpolation into `text/html`.
- **Recommended fix**: HTML-escape `authority` (`&`, `<`, `>`, `"`, `'`), and explicitly block `fakeCheckout` whenever `env.get('NODE_ENV') === 'production'` regardless of `ZARINPAL_DRIVER`.
- **Verification method**: Request `/payments/zarinpal/fake-checkout?Authority=<script>alert(1)</script>` in test env and verify `&lt;script&gt;` appears escaped in HTML.

### `SEC-04` — Overly Permissive CORS Default (`origin: true` + `credentials: true`)
- **Category**: Security Misconfiguration / CORS
- **Severity**: **HIGH**
- **Affected Module**: Backend HTTP Middleware
- **Exact File & Line**: `backend/config/cors.ts:7-8`
- **Description**: When `CORS_ORIGINS` is unset or empty, `origin` defaults to `true` (reflecting **any** `Origin` header) while `credentials: true` is simultaneously enabled!
- **Why it matters**: Any malicious third-party website can make credentialed cross-origin requests if cookies or ambient credentials are used, and can read any API responses on behalf of visiting users in misconfigured deployments.
- **Expected behavior**: Fail closed in production (`CORS_ORIGINS` required or empty allowlist `[]` unless explicitly configured), never combine wildcard/reflected `origin: true` with `credentials: true`.
- **Current behavior**: Reflects every `Origin` with `Access-Control-Allow-Credentials: true` by default.
- **Recommended fix**: Require explicit `CORS_ORIGINS` in `production` (validate in `start/env.ts` or throw at boot if missing), and allow localhost/Capacitor origins (`capacitor://localhost`, `http://localhost`, `https://localhost`) explicitly rather than `origin: true`.
- **Verification method**: Send `Origin: https://evil.example` against production-configured backend and assert `Access-Control-Allow-Origin` is absent.

### `SEC-05` — Sensitive Field Exposure (`ownerUserId` Publicly) & Unauthenticated History Enumeration
- **Category**: Excessive Data Exposure / Broken Access Control
- **Severity**: **HIGH**
- **Affected Module**: Public Business Discovery & Snapshot Endpoints
- **Exact File & Line**: `backend/app/transformers/domain_transformers.ts:13-37`, `backend/app/controllers/history_controller.ts:1-42`, `backend/start/routes.ts:43-44`
- **Description**:
  1. `toBusinessDto` returns `ownerUserId: b.ownerUserId` on ALL public discovery endpoints (`/businesses`, `/businesses/:id`, `/businesses/featured`, `/popular`, `/nearby`).
  2. `GET /services/:id/history-snapshot` and `GET /employees/:id/history-snapshot` have **no `middleware.auth()`** and **no soft-delete or authorization filters**—any unauthenticated internet caller can enumerate all historical/deleted/inactive services and employee names across all businesses.
- **Why it matters**: Leaks internal user IDs (`ownerUserId`) publicly (violating the project's own rule in `frontend/app/types/employee.ts` that internal user IDs must not leak to customers) and exposes private/deleted catalog & staff records without authentication.
- **Expected behavior**: Strip `ownerUserId` from public `toBusinessDto` (expose only in owner/admin DTOs); require `middleware.auth()` on history snapshot endpoints and restrict access to users who actually have a booking referencing that `serviceId`/`employeeId` (or return snapshots inline inside `/bookings/mine` & `/bookings/:id` and remove standalone public endpoints).
- **Current behavior**: `ownerUserId` exposed publicly; unauthenticated enumeration on `/history-snapshot`.
- **Recommended fix**: Remove `ownerUserId` from `toBusinessDto`; protect history snapshot routes with auth + booking-ownership check (or deprecate them in favor of inline booking snapshots).
- **Verification method**: Request `/businesses` and confirm `ownerUserId` is absent; request `/services/:id/history-snapshot` unauthenticated and confirm `401`.

### `SEC-06` — Web Access Token Stored in Non-HttpOnly Cookie + Unimplemented `AUTH_MODE=dual`
- **Category**: Session Management / XSS Token Exposure
- **Severity**: **HIGH**
- **Affected Module**: Frontend Web Auth Storage & Backend Auth Config
- **Exact File & Line**: `frontend/app/services/api/token-store.ts:27-39`, `backend/.env.example`, `backend/start/env.ts`
- **Description**: On web, `ApiTokenStore` stores the Bearer `accessToken` in `useCookie('wq_access_token')` (JS-readable, non-`HttpOnly`, `sameSite: 'lax'`). Meanwhile `AUTH_MODE=dual` is defined in `backend/.env.example` and `start/env.ts` but unused—the backend issues only Bearer opaque tokens and sets no `HttpOnly` cookie.
- **Why it matters**: Any XSS vulnerability in the web app or third-party script can read `document.cookie` (`wq_access_token`) and exfiltrate long-lived (30-day) session tokens.
- **Expected behavior**: Web sessions should use `HttpOnly; Secure; SameSite=Lax` cookies (via `AUTH_MODE=dual` or Nitro BFF proxy), leaving Bearer tokens for native Capacitor Keystore/Keychain only.
- **Current behavior**: Client-JS-readable cookie stores raw Bearer token on web; `AUTH_MODE=dual` is dead config.
- **Recommended fix**: Implement `HttpOnly` session cookie issuance/reading on backend when `AUTH_MODE=dual` (for web) or proxy web auth through Nuxt Nitro server routes setting `HttpOnly` cookies, and shorten token TTL / add refresh rotation.
- **Verification method**: Inspect `Set-Cookie` / `document.cookie` in browser DevTools after web login; verify `wq_access_token` is not accessible via JS.

### `SEC-07` — Android `allowBackup="true"`, Missing R8/ProGuard Shrinking, & Package Remnant
- **Category**: Mobile App Hardening / Data Protection
- **Severity**: **HIGH**
- **Affected Module**: Android Native Wrapper
- **Exact File & Line**: `frontend/android/app/src/main/AndroidManifest.xml:5`, `frontend/android/app/build.gradle:21-25`
- **Description**:
  1. `AndroidManifest.xml` sets `android:allowBackup="true"` without `dataExtractionRules` or `fullBackupContent` exclusions, allowing ADB/cloud backup of WebView cookies, localStorage, and app state (`wq_api_session`, `wq_pending_payment`).
  2. `buildTypes.release` sets `minifyEnabled false`, shipping unobfuscated Java/resource metadata without code shrinking.
- **Why it matters**: Increases risk of local data extraction via backup/restore on unlocked/shared devices and simplifies reverse engineering of native bridge code.
- **Expected behavior**: Set `android:allowBackup="false"` (or strict backup exclusion rules for `shared_prefs`/WebView storage) and enable `minifyEnabled true` + `shrinkResources true` with tested ProGuard keep rules for Capacitor plugins.
- **Current behavior**: Backups enabled, release minification disabled.
- **Recommended fix**: Set `android:allowBackup="false"` in `AndroidManifest.xml`; configure `minifyEnabled true` + `shrinkResources true` and verify release APK/AAB behavior.
- **Verification method**: Inspect merged release `AndroidManifest.xml` and APK/AAB build output.

### `SEC-08` — Unverified Image Magic Bytes & Missing MinIO Public Policy / Rate-Limit on Uploads
- **Category**: File Upload Security
- **Severity**: **MEDIUM**
- **Affected Module**: Avatar Upload (`POST /users/me/avatar`)
- **Exact File & Line**: `backend/app/services/users/profile_service.ts:50-87`
- **Description**: `uploadAvatar()` relies on Adonis bodyparser's `extname` + client-supplied `contentType` (`file.type`/`file.subtype`) and writes the raw uploaded buffer directly to storage without verifying image magic bytes (file signature) or re-encoding/stripping EXIF metadata (GPS/camera metadata). Also, `POST /users/me/avatar` has no dedicated rate limit.
- **Why it matters**: A client can upload crafted files with spoofed MIME/extension or retain sensitive EXIF geolocation metadata inside public avatars.
- **Expected behavior**: Inspect file magic bytes (`jpeg`/`png`/`webp`), re-encode/strip EXIF via an image processor (e.g. `sharp`), serve with `X-Content-Type-Options: nosniff`, and apply upload rate limiting.
- **Current behavior**: Raw buffer uploaded based on extension/multipart header; EXIF preserved.
- **Recommended fix**: Validate magic bytes + re-encode uploaded avatars (stripping EXIF) before uploading to MinIO/object storage.
- **Verification method**: Upload a polyglot/non-image file renamed to `.jpg` (must fail `422`), and inspect uploaded JPEG for stripped EXIF tags.

### `SEC-09` — No Brute-Force Rate Limit on `POST /auth/verify-otp` & Failed SMS Consumes Request Quota
- **Category**: Rate Limiting / Abuse Prevention
- **Severity**: **MEDIUM**
- **Affected Module**: OTP Auth (`POST /auth/request-otp`, `POST /auth/verify-otp`)
- **Exact File & Line**: `backend/app/services/auth/auth_service.ts:35-48, 175-204`, `backend/start/routes.ts:30-31`
- **Description**: (1) `requestOtp` writes the `OtpChallenge` row *before* `getSmsProvider().sendOtp()` succeeds, so transient SMS provider failures count against the user's rate limit; (2) `verifyOtp` has no per-IP or per-phone throttling across multiple `requestId`s (an attacker can request 5 challenges/window × 5 attempts = 25 tries, or enumerate `requestId`s without IP throttling); (3) rate-limiting queries PostgreSQL directly without an HTTP rate limiter middleware on auth/payment routes.
- **Recommended fix**: Add HTTP rate-limiting middleware (e.g., `@adonisjs/limiter` backed by Redis in production) on `/auth/*`, `/payments/*`, and `/invites/*`, and only record/commit challenge quota if SMS dispatch succeeds (or mark failed SMS challenges exempt).
- **Verification method**: Exceed `/auth/verify-otp` threshold from one IP and confirm `429` with `Retry-After`.

### `SEC-10` — Known Vulnerable Production Dependencies (`npm audit --omit=dev`)
- **Category**: Supply Chain / Vulnerable Dependencies
- **Severity**: **MEDIUM**
- **Affected Module**: `backend/package.json` & `frontend/package.json`
- **Exact Evidence**:
  - `backend`: `npm audit --omit=dev` exited `1` with **20 vulnerabilities (1 critical `cross-spawn`, 5 high, 14 moderate)**, including `@adonisjs/http-server <=8.2.2` (reported in audit output) and transitive packages.
  - `frontend`: `npm audit --omit=dev` exited `1` with **7 vulnerabilities (1 high `tar <=8.0.1`, 6 moderate)**.
- **Why it matters**: Known CVEs in HTTP server / archive handling / CLI dependencies increase exposure to DoS, path traversal, or command-injection primitives depending on reachability.
- **Recommended fix**: Upgrade `@adonisjs/*` and `nuxt`/build dependencies to patched releases via `npm update` / targeted overrides and re-run `npm audit --omit=dev` + full test suites.
- **Verification method**: `npm audit --omit=dev` returns zero critical/high vulnerabilities.

### `SEC-11` — Missing HTTP Security Headers & `X-Powered-By` / CSP Hardening
- **Category**: Transport & Browser Security Headers
- **Severity**: **MEDIUM**
- **Affected Module**: Backend API & Frontend SSR Server
- **Exact File & Line**: `backend/start/kernel.ts`, `frontend/nuxt.config.ts`
- **Description**: Neither the AdonisJS backend nor the Nuxt Nitro server configures baseline HTTP security headers (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options` / `frame-ancestors`, `Referrer-Policy`). Also `backend/config/app.ts` was inspected and `http` settings rely on defaults.
- **Recommended fix**: Configure security headers at Nitro/reverse-proxy (Nginx/Cloudflare) and AdonisJS response middleware (`nosniff`, `Referrer-Policy: no-referrer`, `frame-ancestors 'none'` for API).
- **Verification method**: Inspect response headers on `/health` and `/` in staging.

### `SEC-12` — Unbounded Deep Link Path & `PaymentService.initiate` Lack of `returnClient` Validation
- **Category**: Mobile Deep Link / Open Redirect Hygiene
- **Severity**: **MEDIUM**
- **Affected Module**: Android Deep Links & Payment Callback
- **Exact File & Line**: `frontend/android/app/src/main/AndroidManifest.xml:25-31`, `backend/app/controllers/payments_controller.ts:12, 23`
- **Description**: `AndroidManifest.xml` matches any `nobati://*` URI without constraining `android:host="payments"` and `android:pathPrefix="/return"`. While `04.deep-links.client.ts` currently filters with `isPaymentReturnUrl()`, tightening the manifest intent filter prevents unrelated `nobati://` URLs from launching `MainActivity`.
- **Recommended fix**: Restrict `<data android:scheme="nobati" android:host="payments" android:pathPrefix="/return" />` in `AndroidManifest.xml` (and align `strings.xml` `custom_url_scheme`).
- **Verification method**: Test `adb shell am start -d "nobati://payments/return?rid=test"` (opens app) vs arbitrary `nobati://other` (ignored).

### `SEC-13` — Sensitive Operational Data & Authority Tokens Logged in Tracked Artifacts / Emulator Tests
- **Category**: Information Disclosure / Repo Hygiene
- **Severity**: **LOW**
- **Affected Module**: Repo Artifacts (`backend/*.log`, `frontend/android-run-report.json`)
- **Exact File & Line**: `backend/.dev-server.out.log` (414 KB), `frontend/android-run-report.json:33`
- **Description**: Tracked log/test artifacts contain local server logs, fake Zarinpal authority IDs, and developer Windows paths (`C:\Users\amirz\...`). No real production credentials or live API keys were found in `.env.example` or source code.
- **Recommended fix**: Remove tracked log/report/XML artifacts from Git and add patterns to `.gitignore`.
- **Verification method**: `git ls-files` shows zero `.log` or emulator XML dump files.

### `SEC-14` — Missing Security Guard on `PaymentsController.callback` Origin / Zarinpal Server Verification
- **Category**: Payment Callback Hardening
- **Severity**: **LOW**
- **Affected Module**: Payments Callback (`GET /payments/zarinpal/callback`)
- **Exact File & Line**: `backend/app/controllers/payments_controller.ts:36-62`, `backend/app/services/payments/payment_service.ts:154-206`
- **Description**: Note as a positive control that `PaymentService.verify()` ignores `Status` query param for final state and queries Zarinpal `verify` API directly (`SEC` good practice). However, `handleCallback` *immediately* calls `failPayment(payment, 'failed')` whenever `?Status=NOK` (or any status !== `'OK'`) is passed on the unauthenticated `GET /payments/zarinpal/callback` URL! An attacker who learns or guesses an in-flight `Authority` before payment completion could hit `callback?Authority=...&Status=NOK` and prematurely cancel the customer's pending booking!
- **Why it matters**: Zarinpal callback URLs have no HMAC signature; trusting `Status !== 'OK'` unauthenticated on a public `GET` endpoint allows cancelling a victim's pending booking if `Authority` leaks (though `Authority` is high-entropy UUID/36-char string in Zarinpal, it appears in browser history/referrers).
- **Recommended fix**: On `Status !== 'OK'`, either verify against Zarinpal `verifyPayment()` before cancelling the booking, or mark `payment` failed only after confirming with gateway / letting user retry within `holdExpiresAt`.
- **Verification method**: Hit `GET /payments/zarinpal/callback?Authority=<active>&Status=NOK` and verify whether gateway-verified cancellation vs premature booking cancellation occurs.

### `SEC-15` — Secret Management Check (`.env.example` & `start/env.ts`)
- **Category**: Secrets & Configuration
- **Severity**: **INFORMATIONAL**
- **Description**: No hardcoded production API keys, private signing keys, or database passwords were found in the repository (`backend/.env.example`, `frontend/.env.example`, `start/env.ts`). `FAKE_OTP_CODE` bypass is properly gated to `NODE_ENV ∈ {development, test}` AND `SMS_DRIVER === 'fake'`. Note that `backend/config/app.ts` or `start/env.ts` should ensure `APP_KEY` entropy and never reuse dev defaults in production.
