# 11 — Dependency-Aware Implementation Roadmap (`Nobati` / نوبتی)

**Source Basis**: Consolidated from `audit-report/00`–`10` and `12`–`15`.
**Execution Mode**: Wave-by-wave implementation per Global Engineering Rules.

---

## 0. Implementation Progress & Wave Status

| Wave | Scope | Status | Verification Summary & Remaining Blockers |
|---|---|---|---|
| **Wave 1 (M0 Core)** | `U-01`, `U-02`, `U-03`, `U-04`, `U-05`, `U-09` | **CODE COMPLETE — DB RUNTIME PENDING** | `frontend`: `typecheck`, `build`, `generate:mobile` (`exit 0`), `vitest` (`21 passed`, `8 integration skipped` — API/DB server not running), `eslint` on touched files (`0 errors`). `backend`: `typecheck`, `build` (`exit 0`), `node ace test` (`33 passed` incl. `cors_prod_guard.spec.ts` & `health.spec.ts` XSS/401 tests, `20 DB tests skipped` — PostgreSQL unavailable in sandbox), `eslint` on touched files (`0 errors`). `npm audit --omit=dev`: `cross-spawn` (CRITICAL) fixed in backend; `frontend/package-lock.json` updated; remaining upstream-gated high advisories require major-version upstream bumps (`minio -> query-string -> decode-uri-component`, `@adonisjs/lucid -> @faker-js/faker`, `nuxt/nitropack -> @mapbox/node-pre-gyp -> tar`). **Pending Runtime Gate**: Execute `node ace migration:run` (`1730000000021`) + all 20 DB-backed functional tests against PostgreSQL. |
| **Wave 2 (M0 Guards & SSR)** | `U-06`, `U-07`, `U-08`, `U-10` | **CODE COMPLETE — DB RUNTIME PENDING** | `backend`: `typecheck`, `build` (`exit 0`), `node ace test` (`39 passed` incl. `env_prod_guard.spec.ts` & `auth_dual_mode.spec.ts`, `21 DB tests skipped` — PostgreSQL unavailable in sandbox), `eslint` on touched files (`0 errors`); `NODE_ENV=production` boot without `ZARINPAL_MERCHANT_ID` crashes (`exit 1`) and `GET /media/test.png` + `GET /payments/zarinpal/fake-checkout` return `404` in production. `frontend`: `typecheck`, `vitest` (`27 passed`, `8 integration skipped`), `eslint` on touched files (`0 errors`); `CAPACITOR_BUILD=1 NUXT_PUBLIC_API_MODE=mock` & `http://127.0.0.1` fail (`exit 1`), `apiMode=api` + `https://api.nobati.ir` `generate:mobile` & `build` pass (`exit 0`); SSR probe across 16 routes produces `0` `[NUXT_E1001]` warnings and `/business/biz_narenj` renders full SSR HTML; live preview running on `0.0.0.0:3000`. **Pending Runtime Gate**: Execute DB-backed functional tests (`AUTH_MODE=dual` HTTP cookie/Bearer flow in `auth.spec.ts` + Wave 1 DB suite) against PostgreSQL. |
| **Wave 3 (`M1` Customer/Owner)** | `U-11`–`U-20` | **CODE COMPLETE — DB RUNTIME PENDING** | `backend`: `typecheck`, `build` (`exit 0`), `node ace test` (`46 passed`, `24 DB tests skipped` — PostgreSQL unavailable in sandbox), `eslint` on touched files (`0 errors`); added `tests/unit/wave3_hardening.spec.ts` (`7` unit tests for `Retry-After`, image EXIF/magic bytes, sliding-window rate limiter, MinIO bucket reset, `normalizeWeek`, date validation) and `tests/functional/wave3_m1.spec.ts`. `frontend`: `eslint app tests` (`0 errors`), `nuxi typecheck` (`0 errors`), `vitest` (`31 passed`, `8 integration skipped` incl. `tests/unit/wave3_m1.spec.ts`), `nuxt build` (`exit 0`), `generate:mobile` (`exit 0`, 25 routes); SSR route probe on `127.0.0.1:3000` (`/`, `/search?sort=nearest`, `/login`, `/legal/privacy`, `/legal/terms`, `/owner/businesses`, `/owner/businesses/new`) returned HTTP `200`/`302` with `0` `[NUXT_E1001]` warnings. **Pending Runtime Gate**: Execute DB-backed functional tests (`wave3_m1.spec.ts`, `booking_payment.spec.ts`, etc.) and Playwright E2E flows against live PostgreSQL + API. |
| **Wave 4 (`M2` Employee & Foundations)** | `U-21`–`U-25` | **CODE COMPLETE — DB RUNTIME PENDING** | `backend`: `tsc --noEmit` (`0 errors`), `eslint` on touched/new Wave 4 files (`0 errors`), `node ace test` (`50 passed`, `28 DB tests skipped` — PostgreSQL unavailable in sandbox), `node ace build` (`exit 0`); added migrations `022_admin_roles.ts`, `023_user_activity_and_lifecycle.ts`, `024_harden_admin_audit_events.ts`, `EmployeeWorkspaceService`/`Controller`, `SystemAdminMiddleware` role matrix, `paginateQuery` + `parsePagination`, `ActivityService` + `AnalyticsController`, `AuditLogger` with secret redaction, and `tests/{unit,functional}/wave4_m2.spec.ts`. `frontend`: `eslint app tests` (`0 errors`), `nuxi typecheck` (`0 errors`), `vitest` (`34 passed`, `8 integration skipped` incl. `tests/unit/wave4_m2.spec.ts`), `nuxt build` (`exit 0`), `generate:mobile` (`exit 0`, 26 routes); replaced all 4 `<AppPlaceholderPage>` screens in `pages/employee/*`, added `/invites` accept UI and Owner send/revoke invite UI, and extended `UserCapability` with `{ kind: 'admin', role }`; SSR probe on `127.0.0.1:3000` (`/employee`, `/employee/schedule`, `/employee/bookings`, `/employee/more`, `/invites`, `/profile`) returned HTTP `302` cleanly. **Pending Runtime Gate**: Run migrations `022`–`024`, DB-backed `wave4_m2.spec.ts` (Employee RBAC isolation, monotonic `registration_seq`, Postgres `admin_audit_events` immutability trigger), and Playwright E2E employee invite flow against live PostgreSQL. |
| **Wave 5 (`M3` Centralized Admin Panel)** | `U-26`–`U-33` | **CODE COMPLETE — DB RUNTIME PENDING** | `backend`: `tsc --noEmit` (`0 errors`), `eslint` on all Wave 5 files (`0 errors`), `node ace test` (`53 passed, 31 DB tests skipped` — PostgreSQL unavailable in sandbox), `node ace build` (`exit 0`); added migration `025_categories_and_professions.ts`, `Profession`/`CategoryProfession` models, `AdminUsersService`, `AdminBusinessesService`, `AdminEmployeesService`, `AdminCategoriesService`, `AdminProfessionsService`, `AdminBookingsService`, `AdminServicesService`, `AdminPaymentsService`, `AdminOverview` + enhanced `AdminService.listAuditPaginated`, `start/routes/admin.ts` RBAC routes, `BusinessDiscoveryService.listCategories()` active/non-deleted filter, and `tests/{unit,functional}/wave5_m3.spec.ts`. `frontend`: `nuxi typecheck` (`0 errors`), `eslint app tests` (`0 errors`), `vitest run` (`37 passed, 8 skipped` incl. `tests/unit/wave5_m3.spec.ts`), `nuxt build` (`exit 0`), `generate:mobile` (`exit 0`, 36 prerendered routes); added `'admin'` capability guard, `types/admin.ts`, `ApiAdminService` + `MockAdminService`, `useAdminTableQuery`, `layouts/admin.vue`, reusable `Admin{DataTable,FilterBar,ConfirmModal}.vue`, all 13 `/admin/*` pages, and gated admin entry in `pages/profile/index.vue`. **Pending Runtime Gate**: Run migration `025` + DB-backed `wave5_m3.spec.ts` against live PostgreSQL. |
| **Wave 6 (`M4` Commercial, Content, Support & Dev Parity)** | `U-34`–`U-38` + Post-Login Session Fix | **CODE COMPLETE — DB RUNTIME PENDING** | Fixed post-login session-ended bug (`MockAuthService` synchronous `sessionCookie` + `memorySession` sync, `MockBookingService`/`MockChatService` synchronous cookie binding, `ApiTokenStore` `isHttpsClient` `secure` flag, and `getAuthCookieOptions` cross-site HTTPS `SameSite=none; Secure`). `backend`: `tsc --noEmit` (`0 errors`), `eslint` on all Wave 6/auth files (`0 errors`), `node ace test` (`58 passed, 31 DB tests skipped` — PostgreSQL unavailable in sandbox), `node ace build` (`exit 0`); added migrations `026_packages_discounts_campaigns.ts` & `027_notifications_reviews_support_settings.ts`, 11 Wave 6 models + `Booking` discount columns, `SegmentationService`, `DiscountService`, `PackageService`, `CampaignService`, `NotificationService`, `ReviewService`, `SupportService`, `PlatformConfigService`, `AdminCampaignsController`, `DiscountsController`, `NotificationsController`, `ReviewsController`, `SupportController`, `AdminConfigController`, `BookingService.create` promo integration, and `FakeZarinpalGateway` persistence + `fakeCheckout` `verify-fail`/`needs_refund` + dev OTP logging (`U-38`). `frontend`: `nuxi typecheck` (`0 errors`), `eslint app tests` (`0 errors, 0 warnings`), `vitest run` (`40 passed, 8 skipped` incl. `wave6_m4_and_auth_session.spec.ts`), `nuxt build` (`exit 0`), `generate:mobile` (`exit 0`, 44 prerendered routes); replaced `UnavailableNotificationService`/`UnavailableReviewService` with `ApiNotificationService`/`ApiReviewService`, added `SupportService`/`DiscountService`/`BannerService`, promo checkout in `/booking`, live `/notifications`, `/support`, `/business/[id]` reviews, home banners, and all 7 `/admin/{campaigns,discounts,packages,reviews,support,banners,settings}` pages; SSR probe on `127.0.0.1:3001` returned HTTP `200`/`302` cleanly. **Pending Runtime Gate**: Run migrations `026`–`027` + DB-backed tests against live PostgreSQL. |
| **Wave 7 (`M5` Release Gate)** | `U-39`–`U-43` | **CODE COMPLETE — EXTERNAL RUNTIME GATES PENDING** | `backend`: `tsc --noEmit` (`0 errors`), `eslint` on Wave 7 files (`0 errors`), `node ace test` (`60 passed, 31 DB tests skipped` incl. `wave7_m5.spec.ts` security headers tests), `node ace build` (`exit 0`); upgraded `jobs:process` (`FOR UPDATE SKIP LOCKED` + `--watch` 60s worker loop), added `SecurityHeadersMiddleware`, `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml`, and `docs/ci-workflow.yml` (copy to `.github/workflows/ci.yml` with `workflows` GitHub permission) (`U-39`, `U-40`). `frontend`: `nuxi typecheck` (`0 errors`), `eslint app tests` (`0 errors, 0 warnings`), `vitest run` (`43 passed, 8 skipped` incl. `wave7_m5.spec.ts`), `nuxt build` (`exit 0`), `generate:mobile` (`exit 0`, 44 routes), `node --check scripts/*.mjs` (`exit 0`); added Nuxt SSR `routeRules` security headers (`curl -I` verified on `127.0.0.1:3001`), static `import('@capacitor/app')` in `system-back.ts`, `android:allowBackup="false"`, `ACCESS_COARSE_LOCATION`, restricted `nobati://payments/return` deep link, R8 + `NOBATI_KEYSTORE_*` release signing in `build.gradle` + `proguard-rules.pro`, cross-platform `scripts/*.mjs`, and `docs/RELEASE_CHECKLIST.md` (`U-40`–`U-43`). **Pending External Gates**: Copy `docs/ci-workflow.yml` to `.github/workflows/ci.yml`; run `docker compose up --build` + CI DB suite against PostgreSQL; run `./gradlew assembleRelease bundleRelease` with owner keystore + `android-device-flows.mjs` (9/9) on Android emulator; obtain written Cafe Bazaar/Myket Zarinpal policy sign-off (`U-43`). |
| **Wave 8 (`M6` Post-MVP Hardening & Hygiene)** | `U-44`–`U-53` | **NEXT / PENDING** | Ready to execute optional post-MVP hardening & hygiene (`U-44`–`U-53`). |

---

## 1. Duplicate Finding Merge Map

Across the 15 domain audit reports, **78 raw finding IDs** contain several overlapping root causes. Merging them avoids duplicate work and conflicting edits:

| Merged Cluster | Raw Finding IDs Merged | Canonical Root Cause & Resolution Target |
|---|---|---|
| **M-01** | `FE-07` + `AND-04` + `SEC-07` | Capacitor Android bundle safety: `@vite-ignore` dynamic import breaks Back button, `allowBackup="true"`, `minifyEnabled false` -> `U-41` (`TASK-010`) |
| **M-02** | `SEC-02` + `DB-01` + `BE-07` | Payment initiation security & integrity: global `idempotencyKey` IDOR, missing `(user_id, idempotency_key)` constraint, missing hold/status lock, & wrong retry URL -> `U-03` (`TASK-003`) |
| **M-03** | `SEC-03` + `ENV-02` | Dev-only endpoints exposed in production: reflected XSS in `fakeCheckout` + missing `NODE_ENV === 'production'` `404` gate on `fakeCheckout` & `/media/*` -> `U-05`, `U-06` (`TASK-005`, `TASK-044`) |
| **M-04** | `OPS-03` + `ENV-03` | Frontend defaults `apiMode: 'mock'` with zero production/Capacitor build guard -> `U-07` (`TASK-044`) |
| **M-05** | `BE-08` + `ADMIN-03` | Unvalidated `AdminService` status filter, `.limit(100)` non-paginated queries, & missing pagination contract -> `U-17`, `U-23` (`TASK-020`, `TASK-045`) |
| **M-06** | `FE-01` + `AND-07` + `TD-05` | Dead home notification bell, stubbed notification/review services, & placeholder UI surfaces -> `U-15`, `U-36`, `U-37` (`TASK-009`, `TASK-052`) |
| **M-07** | `BE-09` + `SEC-08` + `OPS-05` | MinIO storage reliability & security: `ensureBucketPromise` error caching, image magic-byte/EXIF stripping, public bucket policy, & backups -> `U-19`, `U-51` (`TASK-021`, `TASK-034`) |
| **M-08** | `OPS-06` + `SEC-13` + `TD-06` | Tracked `.log`, `android-ui*.xml`, and `android-run-report.json` with dev tokens/authorities in Git -> `U-53` (`TASK-041`) |
| **M-09** | `AND-02` + `TD-01` | Legacy `vaqtino`/`waqtino`/`wq_` naming remnants (`MainActivity.java` package dir, `dev/design.vue`, `vaqtino.code-workspace`) -> `U-53` (`TASK-040`) |
| **M-10** | `TD-04` + `QA-04` | Backend Prettier errors + frontend ESLint errors & Windows-hardcoded paths in `scripts/android-*.mjs` -> `U-42`, `U-53` (`TASK-013`, `TASK-038`) |
| **M-11** | `DB-02` + `TD-08` | Disconnected `business_members` table & dual employee-linking implementations (`EMPLOYEE_LINK_ENABLED` vs `EmployeeInviteService`) -> `U-20` (`TASK-019`) |
| **M-12** | `TD-02` + `ENV-05` | Unused `AUTH_MODE=dual`, dead `apiInternalBaseUrl`, and obsolete Prisma/Mongo spec doc -> `U-10`, `U-51` (`TASK-011`, `TASK-036`) |

---

## 2. Genuine Release Blockers vs. Optional Improvements

### Mandatory V1 Release Blockers (Must Complete Before Web Launch or Cafe Bazaar / Myket Submission)
- **Milestone M0 — Green Build, Critical Security & Fail-Closed Environment (`U-01`–`U-10`)**: `login/otp.vue` TS fix, atomic OTP verify, payment IDOR + `(user_id, idempotency_key)` + hold guards, `EmployeeManagementService.view()` DTO fix, XSS + fail-closed CORS, DTO `ownerUserId` & `HistoryController` lock-down, fail-closed prod providers & Capacitor `mock` guard, production dependency upgrades & `HttpOnly` dual auth, `NUXT_E1001` SSR fixes.
- **Milestone M1 — Customer & Business Owner Panel Completeness (`U-11`–`U-20`)**: Payment retry UI + `PRICE_CHANGED` loop fix, Privacy/Terms + `DELETE /users/me`, Owner Business Create/Edit UI (`info.vue` + `new.vue`), Owner Booking Management (`manage.vue` unlock + backend APIs) + home bell fix, booking concurrency/horizon/employee-service guards, same-day slot filtering, schedule update fix, `business_members` unification, client/backend N+1 elimination, search nearest/pagination, MinIO & OTP upload/rate-limit hardening.
- **Milestone M2 — Mandatory V1 Employee Panel, Activity Tracking & Admin Foundations (`U-21`–`U-25`)**: Complete Employee Panel (backend `/employee/*` workspace + 4 frontend pages + invite accept UI), Admin RBAC & `'admin'` capability + pagination utility, `user_activity_events` + `users.registration_seq` + lifecycle columns, hardened immutable `admin_audit_events` + `AuditLogger`.
- **Milestone M3 — Centralized Admin Panel Backend & Frontend (`U-26`–`U-33`)**: Full paginated Admin CRUD for Users (with chronological timeline), Businesses, Employees, Categories (hierarchy/active/image/safe-delete), Professions, Bookings (conflict detection + cancel/reschedule), Services, All Payments/Refunds, Audit Log viewer, and complete responsive RTL `/admin/*` UI.
- **Milestone M4 — Mandatory V1 Commercial, Content, Support & Dev-Mock Parity (`U-34`–`U-38`)**: Deterministic Segmentation + Packages + Discounts + Campaigns (dry-run & approval workflow), Notifications + Reviews + Support Tickets + Banners + Platform Settings (DB + API + App/Admin UI), Dev/Mock provider upgrades (`FakeZarinpal` persistence + `verify-fail`/`needs_refund` buttons + dev OTP logging).
- **Milestone M5 — CI/CD, Worker Scheduling & Android Marketplace Release Gate (`U-39`–`U-43`)**: Docker + CI pipeline + `jobs:process` 60s worker (`FOR UPDATE SKIP LOCKED`), security headers, Android Back button + `allowBackup="false"` + release signing/R8, Android location permission + 9/9 device flow verification, Zarinpal Bazaar/Myket policy sign-off + store assets.

### Optional / Post-MVP Hardening & Code Hygiene (Non-Blocking if Time-Boxed, Recommended Before Scale)
- **Milestone M6 (`U-44`–`U-53`)**: `/ready` probe + `needs_refund` alerting (`TASK-027`), `callback?Status=NOK` retry leniency (`TASK-028`), composite indexes & `CHECK` constraints (`TASK-029`), unified booking policy DTO (`TASK-030`), `MainSeeder` offline assets (`TASK-031`), expanded Vitest/Japa concurrency coverage (`TASK-032`), `useRecentlyViewed` `localStorage` + minor UI tweaks (`TASK-033`), backup/restore docs (`TASK-034`), `targetSdk 36` edge-to-edge inset verification (`TASK-035`), doc cleanup (`TASK-036`), CSV operational exports (`TASK-037`), lint/Prettier/Nuxt config/legacy naming/git artifact/Node engine hygiene (`TASK-038`–`TASK-042`).

---

## 3. Master Dependency & Migration Sequencing Rules

1. **Sequential Migration Numbering Rule**: Parallel agents **must never auto-pick identical migration timestamps**. Reserved migration slots are pre-assigned below:
   - `1730000000021_scope_payment_idempotency.ts` (`U-03`)
   - `1730000000022_admin_roles.ts` (`U-23`)
   - `1730000000023_user_activity_and_lifecycle.ts` (`U-24`)
   - `1730000000024_harden_admin_audit_events.ts` (`U-25`)
   - `1730000000025_categories_and_professions.ts` (`U-29`)
   - `1730000000026_packages_discounts_campaigns.ts` (`U-34`)
   - `1730000000027_notifications_reviews_support_settings.ts` (`U-36`)
   - `1730000000028_indexes_and_checks.ts` (`U-46`)
2. **File-Ownership Lock During Parallel Lanes**: No two parallel units in the same wave touch the same file. Shared routing (`backend/start/routes.ts`, `frontend/app/config/navigation.ts`) is either modified in a short sequential integration step or split into dedicated route registrar files (`backend/start/routes/admin.ts`, `routes/employee.ts`).
3. **PostgreSQL Requirement**: Starting at `U-02`, an active PostgreSQL instance is mandatory for `node ace migration:run` and `node ace test` so zero tests are skipped.

---

## 4. Phase-by-Phase Implementation Units

### Milestone M0 — Green Build, Critical Security & Fail-Closed Environment

| Unit | Task / Findings | Parallelism & Deps | Scope & Exact File Boundaries | Acceptance Criteria | Required Verification / Tests |
|---|---|---|---|---|---|
| **`U-01`** | `TASK-001` (`FE-09`) | **Parallel Lane A** (No deps) | `frontend/app/pages/login/otp.vue` | Fix `verify(value?: (number \| undefined)[])` for `UPinInput` `@complete`. | `cd frontend && npm run typecheck && npm run build` exits `0`. |
| **`U-02`** | `TASK-002` (`SEC-01`) | **Parallel Lane B** (No deps) | `backend/app/services/auth/auth_service.ts`, `backend/tests/functional/auth_booking.spec.ts` | Wrap `verifyOtp` inside `db.transaction` + `.forUpdate()`, mint token only after atomic `consumedAt` write. | Concurrent `Promise.all` `verify-otp` test in `auth_booking.spec.ts` passes (1 session max; maxAttempts strictly enforced). |
| **`U-03`** | `TASK-003` (`SEC-02`, `DB-01`, `BE-07`) | **Parallel Lane C** (Migration `021`) | `backend/app/services/payments/payment_service.ts`, `zarinpal_gateway.ts`, migration `021_scope_payment_idempotency.ts`, `tests/functional/booking_payment.spec.ts` | Scope idempotency to `(user_id, idempotency_key)`, lock booking `.forUpdate()`, check pending/price/hold, fix `paymentUrlFor(existing)` retry URL. | Migration runs cleanly; cross-user key reuse returns `404`/new payment; expired/free booking fails; retry returns checkout URL (`booking_payment.spec.ts`). |
| **`U-04`** | `TASK-004`, `TASK-006` (`BE-05`, `SEC-05`) | **Parallel Lane D** (No deps) | `backend/app/services/owner/employee_management_service.ts`, `app/transformers/domain_transformers.ts`, `app/controllers/history_controller.ts`, `start/routes.ts` | Add `firstName`, `lastName`, `phone`, `userId` to `EmployeeManagementService.view()`; strip `ownerUserId` from `toBusinessDto`; require `auth` + booking ownership on `/history-snapshot`. | `owner_employees.spec.ts` asserts full DTO; public `/businesses` omits `ownerUserId`; unauth `/history-snapshot` returns `401`. |
| **`U-05`** | `TASK-005` (`SEC-03`, `SEC-04`) | **Parallel Lane E** (No deps) | `backend/app/controllers/payments_controller.ts`, `backend/config/cors.ts`, `backend/start/env.ts` | Escape `Authority` HTML in `fakeCheckout` + `404` in prod; fail-closed CORS when `CORS_ORIGINS` unset in prod. | Functional test asserts `<script>` escaped & unauthorized `Origin` receives no `ACAO` header in prod config. |
| **`U-06`** | `TASK-044` (`ENV-01`, `ENV-02`) | **Sequential after `U-05`** | `backend/start/env.ts`, `app/services/sms/sms_factory.ts`, `payments/zarinpal_gateway.ts`, `storage/object_storage.ts`, `controllers/media_controller.ts` | Boot-time validation forbids `*_DRIVER=fake` or missing live keys (`KAVENEGAR_*`, `ZARINPAL_MERCHANT_ID`, `MINIO_*`, `CORS_ORIGINS`, `FRONTEND_URL`) in `NODE_ENV=production`; `/media/*` returns `404` in prod. | Unit/boot test verifying `NODE_ENV=production` without `ZARINPAL_MERCHANT_ID` throws at startup; `/media/*` returns `404` in prod. |
| **`U-07`** | `TASK-044` (`ENV-03`) | **Sequential after `U-01`** | `frontend/nuxt.config.ts`, `frontend/app/layouts/default.vue` | Fail `CAPACITOR_BUILD=1` / `NODE_ENV=production` build if `NUXT_PUBLIC_API_MODE !== 'api'` or HTTP/localhost `apiBaseUrl`; render clear dev/sandbox indicator banner when not in prod live API mode. | `CAPACITOR_BUILD=1 NUXT_PUBLIC_API_MODE=mock npm run generate:mobile` fails with non-zero exit; `apiMode=api` succeeds; Vitest asserts dev banner visibility. |
| **`U-08`** | `TASK-014` (`FE-08`) | **Sequential after `U-01`** | `frontend/app/pages/{search,dev/design,booking/index}.vue`, `composables/use{BusinessDetails,CustomerDiscovery}.ts`, `services/businesses/mock-business-service.ts` | Hoist `useServices()` / `useMockFlags()` before `await`; `return await navigateTo('/')` in `booking/index.vue`. | `curl` across 13 SSR routes produces zero `[NUXT_E1001]` warnings; `/business/biz_narenj` renders full SSR HTML. |
| **`U-09`** | `TASK-011` (`SEC-10`) | **Parallel Lane F** (No deps) | `backend/package.json`, `frontend/package.json`, lockfiles | Upgrade `@adonisjs/http-server`, `tar`, `cross-spawn`, and vulnerable transitive packages. | `npm audit --omit=dev` reports 0 critical and 0 high vulnerabilities in both `backend/` and `frontend/`. |
| **`U-10`** | `TASK-011` (`SEC-06`, `ENV-05`) | **Sequential after `U-02`, `U-07`** | `backend/app/controllers/auth_controller.ts`, `backend/app/middleware/auth_middleware.ts`, `frontend/app/services/api/{http-client,token-store}.ts` | Implement `AUTH_MODE=dual`: web sets `HttpOnly; Secure; SameSite=Lax` cookie (`credentials: 'include'`); native Capacitor keeps Bearer via Keystore. | Web browser `document.cookie` contains no raw Bearer token; authenticated requests work on web cookie + native Bearer. |

---

### Milestone M1 — Customer & Business Owner Panel Completeness

| Unit | Task / Findings | Parallelism & Deps | Scope & Exact File Boundaries | Acceptance Criteria | Required Verification / Tests |
|---|---|---|---|---|---|
| **`U-11`** | `TASK-007` (`FE-02`, `FE-03`) | **Sequential after `U-03`** | `frontend/app/pages/bookings/[id]/index.vue`, `booking/{index,success}.vue`, `types/booking.ts` | Display `paymentStatus` + "تکمیل پرداخت" retry CTA for unpaid pending holds; update price & retry cleanly on `PRICE_CHANGED`. | Playwright E2E tests for abandoned payment resume and mid-flow price change. |
| **`U-12`** | `TASK-008` (`AND-05`) | **Parallel Lane A** (After `U-01`) | `frontend/app/pages/legal/{privacy,terms}.vue`, `pages/login/index.vue`, `pages/settings.vue`, `backend/app/controllers/users_controller.ts`, `services/users/profile_service.ts`, `start/routes.ts` | Publish Persian Privacy Policy & Terms pages; implement `DELETE /users/me` (anonymize PII, revoke tokens, block if active future bookings/owned active business) + confirmation modal in UI. | Backend functional test for `DELETE /users/me` + token invalidation; Playwright test for legal links & account deletion flow. |
| **`U-13`** | `TASK-012`, `TASK-017` (`BE-01`–`BE-04`, `DB-03`) | **Parallel Lane B** (After `U-03`) | `backend/app/services/bookings/booking_service.ts`, `availability/availability_query_service.ts`, `controllers/bookings_controller.ts`, `businesses_controller.ts` | Validate `employee_services`, exact `end`, `horizonDays` (14), `YYYY-MM-DD` dates (`422`), filter past hours today, transaction+row-lock on `cancel`/`reschedule`, lock `businesses` row first on `create`/`reschedule`. | Concurrent double-booking (`employeeId` + `null`) test passes; past-hour/invalid-date/wrong-employee tests return `422`. |
| **`U-14`** | `TASK-018` (`BE-06`) | **Parallel Lane C** (No deps) | `backend/app/services/owner/availability_management_service.ts` | Reject `enabled: true` with `intervals: []` (`422`); preserve existing `id` in `updateOrCreate`. | Functional test updating schedule twice confirms `id` unchanged and empty enabled intervals rejected. |
| **`U-15`** | `TASK-009` (`FE-01`, `FEAT-21`) | **Parallel Lane D** (After `U-13`) | `backend/app/controllers/owner_bookings_controller.ts` (new), `services/owner/owner_booking_service.ts` (new), `frontend/app/components/customer/CustomerHomeHeader.vue`, `pages/owner/business/[businessId]/{manage.vue,bookings/*}` | Fix Home bell link (remove fake dot); build paginated `/owner/businesses/:id/bookings` + `confirm/cancel/complete/no-show` endpoints & Owner Booking Management UI. | Backend RBAC + booking transition functional tests; Playwright owner confirm/complete/cancel flow; bell navigates cleanly. |
| **`U-16`** | `TASK-023` (`FEAT-17`) | **Parallel Lane E** (After `U-01`) | `backend/app/controllers/owner_controller.ts`, `services/owner/owner_service.ts`, `frontend/app/pages/owner/businesses/{index,new}.vue`, `owner/business/[businessId]/info.vue`, `services/owner/api-owner-service.ts` | Add `PATCH /owner/businesses/:id`; wire Create Business (`/owner/businesses/new`) and Edit Business (`info.vue`) in frontend. | Backend owner create/update functional test + Playwright owner business creation/edit E2E. |
| **`U-17`** | `TASK-016`, `TASK-020` (`FE-04`, `DB-04`, `BE-07`, `BE-08`) | **Parallel Lane F** (No deps) | `backend/app/exceptions/app_exception.ts`, `services/availability/availability_query_service.ts`, `bookings/booking_service.ts`, `owner/*`, `frontend/app/composables/useCustomerBookings.ts` | Emit `Retry-After` on `429`; reduce `getDateAvailability` to `<=6` SQL queries; embed `businessName`/`categoryName` in booking DTO; eliminate `4xN` client calls; SQL-paginate `listMine`. | Query-count assertion (`<=6` queries on `/availability/range`); Network test confirms `/bookings` fires `<=2` requests; `429` returns `Retry-After`. |
| **`U-18`** | `TASK-024` (`FE-05`) | **Parallel Lane G** (After `U-08`) | `frontend/app/composables/useSearch.ts`, `pages/search.vue`, `backend/app/services/businesses/business_discovery_service.ts` | Fix `sort=nearest` standalone trigger; add backend pagination & rating filter on `/businesses`. | Seed >50 businesses; Playwright verifies page 2 and `sort=nearest`. |
| **`U-19`** | `TASK-021`, `TASK-022` (`BE-09`, `SEC-08`, `SEC-09`) | **Parallel Lane H** (After `U-06`) | `backend/app/services/storage/{minio_storage,object_storage}.ts`, `users/profile_service.ts`, `auth/auth_service.ts`, `start/routes.ts` | Reset `ensureBucketPromise` on failure; verify image magic bytes + strip EXIF; rate-limit avatar uploads & `POST /auth/verify-otp`; don't burn SMS quota on provider error. | Spoofed `.jpg` upload fails `422`; EXIF stripped; `verify-otp` throttle hits `429`. |
| **`U-20`** | `TASK-019` (`DB-02`, `TD-08`) | **Sequential after `U-04`** | `backend/app/services/auth/auth_service.ts`, `owner/{owner_access,employee_management_service,employee_invite_service}.ts` | Unify `business_members` lifecycle with `employees` & `OwnerAccess`; clean up `business_members` in `unlinkAccount`. | Functional test inviting, accepting, and unlinking employee leaves zero orphaned `business_members` rows. |

---

### Milestone M2 — Mandatory V1 Employee Panel, Activity Tracking & Admin Foundations

| Unit | Task / Findings | Parallelism & Deps | Scope & Exact File Boundaries | Acceptance Criteria | Required Verification / Tests |
|---|---|---|---|---|---|
| **`U-21`** | `TASK-043` (Backend) | **Sequential after `U-20`** | `backend/app/controllers/employee_workspace_controller.ts` (new), `services/employee/employee_workspace_service.ts` (new), `start/routes.ts` | Implement `/employee/dashboard`, `/employee/schedule`, `/employee/bookings` (paginated), `/employee/bookings/:id/{confirm,complete,no-show}` strictly scoped to `employee.user_id === auth.user.id`. | Functional RBAC tests: employee A sees/updates only own bookings; employee B gets `403`/`404`. |
| **`U-22`** | `TASK-043` (Frontend) | **Sequential after `U-21`** | `frontend/app/pages/employee/{index,schedule,bookings,more}.vue`, `pages/invites/index.vue` (new), `services/employee/*` (new), `pages/owner/business/[businessId]/employees/*` | Replace all 4 `<AppPlaceholderPage>` screens with live Employee Dashboard, Schedule, Bookings, and More; add Owner send-invite UI & Invitee accept UI (`/invites`). | Zero `<AppPlaceholderPage>` remains; Playwright E2E employee invite -> accept -> schedule -> complete booking. |
| **`U-23`** | `TASK-045` (`ADMIN-01`, `ADMIN-02`, `ADMIN-03`) | **Parallel Lane A** (Migration `022`) | Migration `022_admin_roles.ts`, `backend/app/services/auth/auth_service.ts`, `middleware/system_admin_middleware.ts`, `utils/pagination.ts` (new), `frontend/app/types/user.ts`, `config/navigation.ts` | Add `admin_role` (`super_admin` \| `ops_support` \| `finance_ops` \| `moderator`), serialize `{ kind: 'admin', role }` in `/auth/me`, build shared `paginate()` & Vine query validator. | Unit & functional tests for admin capability serialization, role permissions, and `paginate()` edge cases (`page=0`, `perPage=500`). |
| **`U-24`** | `TASK-046` (`ACT-01`, `ACT-03`) | **Sequential after `U-23`** (Migration `023`) | Migration `023_user_activity_and_lifecycle.ts`, `models/user_activity_event.ts` (new), `services/analytics/activity_service.ts` (new), `controllers/analytics_controller.ts` (new), `users/auth/bookings/payments/favorites/owner` services | Add `users.registration_seq BIGSERIAL UNIQUE`, `email`, `status`, `status_reason`, `suspended_at`, `last_login_at`, `marketing_opt_in`, `marketing_consent_at`, `deleted_at`; create `user_activity_events`; emit sanitized server events + rate-limited `POST /analytics/events`. | Concurrency signup test proves unique monotonic `registration_seq`; auth->book->pay->logout flow writes ordered events with zero OTP/token leaks. |
| **`U-25`** | `TASK-047` (`ACT-02`) | **Sequential after `U-24`** (Migration `024`) | Migration `024_harden_admin_audit_events.ts`, `models/admin_audit_event.ts`, `services/admin/audit_logger.ts` (new) | Add `before_state`, `after_state`, `actor_ip`, `user_agent`, `request_id` to `admin_audit_events`; add PostgreSQL `BEFORE UPDATE OR DELETE` immutability trigger; implement `AuditLogger.record()` with secret redaction. | DB test attempting `UPDATE`/`DELETE` on `admin_audit_events` fails; `AuditLogger` strips secret keys (`token`, `code`, `password`). |

---

### Milestone M3 — Centralized Admin Panel (Backend & Frontend)

| Unit | Task / Findings | Parallelism & Deps | Scope & Exact File Boundaries | Acceptance Criteria | Required Verification / Tests |
|---|---|---|---|---|---|
| **`U-26`** | `TASK-048` (Users) | **Sequential after `U-25`** | `backend/app/controllers/admin_users_controller.ts` (new), `services/admin/admin_users_service.ts` (new), `start/routes/admin.ts` | Paginated `/admin/users`, detail, edit, activate/deactivate/suspend/restore (with self-protection!), soft-delete + token revocation, `/activity` timeline, `/bookings`, `/payments`. | Functional tests for search/filter/sort/paginate, self-suspension block, token revocation, secret exclusion, & audit logs. |
| **`U-27`** | `TASK-048` (Businesses) | **Parallel w/ `U-26`** (After `U-25`) | `backend/app/controllers/admin_businesses_controller.ts` (new), `services/admin/admin_businesses_service.ts` (new) | Paginated `/admin/businesses`, create, edit, approve/reject/suspend/activate/delete (with live-booking safeguard), sub-views (`employees`, `services`, `schedules`, `bookings`, `activity`). | Functional tests for CRUD, live-booking delete block, sub-views, & `AdminAuditEvent` diff. |
| **`U-28`** | `TASK-048` (Employees) | **Parallel w/ `U-26`** (After `U-25`) | `backend/app/controllers/admin_employees_controller.ts` (new), `services/admin/admin_employees_service.ts` (new) | Paginated cross-business `/admin/employees`, create, edit, status toggle, business assignment/reassignment, schedules, services, bookings. | Functional tests for cross-business employee CRUD & business reassignment. |
| **`U-29`** | `TASK-049` (Categories & Professions) | **Sequential after `U-25`** (Migration `025`) | Migration `025_categories_and_professions.ts`, `models/{profession,business_category}.ts`, `controllers/admin_{categories,professions}_controller.ts` | Add `parent_id`, `is_active`, `image_url`, `deleted_at` to `business_categories`; create `professions` + `category_professions`; paginated CRUD + reorder + safe-delete guards. | Migration up/down; functional CRUD tests + safe-delete rejection when active businesses link to category. |
| **`U-30`** | `TASK-049` (Bookings, Services, Payments, Audit) | **Parallel w/ `U-29`** (After `U-25`) | `controllers/admin_{bookings,services,payments}_controller.ts`, `admin_controller.ts` | Paginated `/admin/bookings` + detail (`booking_events`) + conflict check + audited cancel/reschedule; `/admin/services`; `/admin/payments` (all statuses, not just `needs_refund`); `/admin/audit` (paginated & filtered). | Functional tests for multi-filter pagination, overlap detection, audited cancel, all-status payments, and audit filtering. |
| **`U-31`** | `TASK-050` (Admin Layout & Core Table Kit) | **Parallel w/ `U-26`–`U-30`** (After `U-23`) | `frontend/app/layouts/admin.vue`, `frontend/app/services/admin/*`, `components/admin/{AdminDataTable,AdminFilterBar,AdminConfirmModal}.vue`, `pages/admin/index.vue` | Responsive RTL Admin shell (`access: 'auth', capability: 'admin'`), reusable server-side paginated/sortable/filterable table synced to URL query, KPI dashboard. | Vitest component tests for pagination/query sync + Playwright admin auth guard test (non-admin redirected). |
| **`U-32`** | `TASK-050` (Admin UI: Users, Businesses, Employees) | **Sequential after `U-26`–`U-28`, `U-31`** | `frontend/app/pages/admin/{users,businesses,employees}/{index,[id]}.vue` | Full list/filter/create/edit/status/delete UIs plus User Chronological Activity Timeline & Business/Employee sub-tabs. | Playwright E2E tests covering user timeline inspection, suspension, business approval/edit, and employee assignment. |
| **`U-33`** | `TASK-050` (Admin UI: Categories, Professions, Bookings, Services, Payments, Audit) | **Sequential after `U-29`, `U-30`, `U-31`** | `frontend/app/pages/admin/{categories,professions,bookings,services,payments,audit}/*` | Complete CRUD/detail/conflict-inspection/refund/audit-viewer UI across all remaining core entities. | Playwright E2E tests covering category/profession CRUD, booking cancel/conflict badge, payment refund note, and audit log filter. |

---

### Milestone M4 — Mandatory V1 Commercial, Support, Content & Dev-Mock Parity

| Unit | Task / Findings | Parallelism & Deps | Scope & Exact File Boundaries | Acceptance Criteria | Required Verification / Tests |
|---|---|---|---|---|---|
| **`U-34`** | `TASK-051` (`ACT-03` — Schema & Engine) | **Sequential after `U-29`** (Migration `026`) | Migration `026_packages_discounts_campaigns.ts`, `models/{package,user_package,discount,campaign,campaign_execution}.ts`, `services/campaigns/*` | Create packages, user_packages, discounts, campaigns, campaign_executions; implement deterministic SQL segmentation engine (`registration_seq <= 100`, booking count, signup window, activity, `marketing_opt_in`), promo validation, and dry-run + approval execution. | Functional tests for deterministic `registration_seq <= 100` segment, promo code calculation, and idempotent campaign grant execution. |
| **`U-35`** | `TASK-051` (APIs & Admin UI) | **Sequential after `U-34`, `U-31`** | `backend/app/controllers/admin_campaigns_controller.ts`, `bookings/payments` discount hook, `frontend/app/pages/admin/{campaigns,discounts,packages}.vue` | Expose `/admin/{segments/preview,campaigns,discounts,packages}`, integrate discount codes in checkout, build Admin UI with mandatory dry-run preview before campaign approval. | Functional checkout-with-promo test + Playwright admin campaign dry-run & approval E2E test. |
| **`U-36`** | `TASK-052` (Notifications, Reviews, Support, Banners, Settings — DB & APIs) | **Sequential after `U-34`** (Migration `027`) | Migration `027_notifications_reviews_support_settings.ts`, `controllers/{notifications,reviews,support,admin_config}_controller.ts`, `services/*` | Replace stubbed notification/review services with real DB-backed modules; add support tickets, home banners, and validated `platform_settings`. | Functional tests for review creation/moderation, ticket lifecycle, notification read/broadcast, and dynamic setting updates. |
| **`U-37`** | `TASK-052` (App & Admin UIs) | **Sequential after `U-36`, `U-31`** | `frontend/app/pages/{notifications,support}.vue`, `pages/business/[id].vue` (reviews), `pages/admin/{reviews,support,banners,settings}.vue` | Wire live notification inbox, customer review submission, support/feedback form, and Admin moderation/banner/settings UI. | Playwright tests for customer notification/review/support flows and admin moderation/settings update. |
| **`U-38`** | `TASK-053` (`ENV-04`) | **Parallel Lane A** (After `U-03`, `U-06`) | `backend/app/services/payments/zarinpal_gateway.ts`, `controllers/payments_controller.ts`, `services/sms/sms_provider.ts` | Persist `FakeZarinpalGateway` authorities in dev store/DB; add `verify-fail` and `needs_refund` simulation buttons on dev `fake-checkout`; log dev OTP to logger in `development` when `FAKE_OTP_CODE` is unset. | Functional tests exercising all 4 dev checkout paths (`OK`, `NOK`, `verify-fail`, `needs_refund`). |

---

### Milestone M5 — CI/CD, Worker Scheduling, & Android Marketplace Release Gate

| Unit | Task / Findings | Parallelism & Deps | Scope & Exact File Boundaries | Acceptance Criteria | Required Verification / Tests |
|---|---|---|---|---|---|
| **`U-39`** | `TASK-015` (`OPS-01`, `OPS-02`, `QA-01`, `DB-06`) | **Parallel Lane A** (After `U-01`–`U-38`) | `.github/workflows/ci.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml`, `backend/commands/process_jobs.ts` | Add `FOR UPDATE SKIP LOCKED` to `jobs:process` and run on 60s worker; containerize API + worker + web + Postgres + MinIO; CI runs lint, typecheck, migrations, all tests (zero skips), builds, & E2E. | `docker compose up --build` healthy; CI pipeline green with 0 skipped functional/integration tests. |
| **`U-40`** | `TASK-025` (`SEC-11`) | **Parallel Lane B** (After `U-05`) | `backend/start/kernel.ts`, `frontend/nuxt.config.ts` | Add `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors`, and CSP baseline headers on API & Nuxt SSR. | `curl -I` verifies headers on `/` and `/health`. |
| **`U-41`** | `TASK-010` (`AND-01`, `AND-04`, `FE-07`, `SEC-07`) | **Sequential after `U-07` + Owner Keystore** | `frontend/app/services/native/system-back.ts`, `frontend/android/app/src/main/AndroidManifest.xml`, `android/app/{build.gradle,proguard-rules.pro}` | Static `import('@capacitor/app')` in `system-back.ts`; `android:allowBackup="false"`; tighten deep-link host/path; configure Gradle release signing + R8 (`minifyEnabled true`, `shrinkResources true`) + ProGuard keep rules. | `./gradlew assembleRelease bundleRelease` succeeds; merged manifest confirms `allowBackup="false"`. |
| **`U-42`** | `TASK-013` (`AND-03`, `QA-02`, `QA-04`) | **Sequential after `U-41`** | `frontend/android/app/src/main/AndroidManifest.xml`, `app/utils/device-coords.ts`, `frontend/scripts/android-device-flows.mjs` | Add `ACCESS_COARSE_LOCATION` + Geolocation rationale UX (or city fallback); fix Windows paths & ADB logic in `android-device-flows.mjs`. | `node frontend/scripts/android-device-flows.mjs` passes **9/9** checks (`ok: true`) on Android emulator. |
| **`U-43`** | `TASK-026` (`AND-06`, `AND-07`) | **External / Owner Gate** (After `U-12`, `U-42`) | Store portal configs, `frontend/android/app/build.gradle` (`versionCode`/`versionName`) | Written Cafe Bazaar / Myket approval for Zarinpal PSP on physical service bookings; Enamad/KYC; Persian store screenshots/metadata. | Release sign-off checklist signed by Product & Engineering. |

---

### Milestone M6 — Post-MVP / Optional Hardening & Code Hygiene

*(Non-blocking for core functional V1; execute before high-traffic scale or during stabilization sprint.)*

| Unit | Task / Findings | Parallelism & Deps | Scope & Exact File Boundaries | Acceptance Criteria | Required Verification / Tests |
|---|---|---|---|---|---|
| **`U-44`** | `TASK-027` (`OPS-04`) | Parallel | `backend/start/routes.ts`, `payments/payment_service.ts` | Add `GET /ready` (Postgres + MinIO check), request correlation IDs, Sentry hook, `needs_refund` alert emission. | Functional test verifies `/ready` returns `503` on DB failure. |
| **`U-45`** | `TASK-028` (`SEC-14`) | Parallel (After `U-11`) | `backend/app/services/payments/payment_service.ts` | On `Status=NOK`, mark payment failed without cancelling booking while `holdExpiresAt` is still valid. | Functional test verifies `NOK` followed by retry succeeds. |
| **`U-46`** | `TASK-029` (`DB-05`) | Migration `028` | Migration `028_indexes_and_checks.ts` | Add composite indexes (`bookings`, `otp_challenges`) & `CHECK` constraints (`concurrent_capacity >= 1`, `start_at < end_at`, etc.). | `node ace migration:run` & `rollback` succeed; `EXPLAIN` uses index scans. |
| **`U-47`** | `TASK-030` (`TD-03`) | Parallel | `backend/app/transformers/domain_transformers.ts`, `frontend/app/config/booking-policy.ts`, `composables/useCustomerBookings.ts` | Drive frontend `cancelMinMinutes` & `horizonDays` dynamically from backend DTOs. | Test with custom `cancel_min_minutes = 240`. |
| **`U-48`** | `TASK-031` (`BE-10`) | Parallel | `backend/database/seeders/main_seeder.ts` | Seed `employee_services` link and replace external Unsplash URLs with local assets. | `node ace db:seed` shows selectable employee & offline images. |
| **`U-49`** | `TASK-032` (`QA-03`) | After `U-39` | `backend/tests/functional/*`, `frontend/tests/{unit,e2e}/*` | Add comprehensive tests for `validation.ts`, `useBookingFlow`, `useEmployeeForm`, & concurrency races. | Full `npm test` green in CI. |
| **`U-50`** | `TASK-033`, `TASK-035` (`FE-06`, `FE-09`, `AND-04`) | Parallel | `frontend/app/composables/useRecentlyViewed.ts`, `nuxt.config.ts`, `AppHeader.vue`, `reschedule.vue`, `android/.../styles.xml`, `main.css` | Persist `wq:recently-viewed` in `localStorage`; remove `user-scalable=no`; pass `:src="user.avatarUrl"`; `{ replace: true }` on reschedule; verify API 35/36 edge-to-edge insets. | Playwright + API 36 emulator screenshot check. |
| **`U-51`** | `TASK-034`, `TASK-036` (`OPS-05`, `TD-02`) | Parallel | `docs/DEPLOYMENT.md`, `frontend/docs/waqtino-backend-data-specification.md`, `nuxt.config.ts`, `.env.example` | Document MinIO/Postgres backup & restore drill; remove obsolete Prisma/Mongo doc & dead `apiInternalBaseUrl`. | Executed staging restore drill + clean doc diff. |
| **`U-52`** | `TASK-037` (`Report 12`) | After `U-33` | `backend/app/controllers/admin_reports_controller.ts`, `frontend/app/pages/admin/reports.vue` | Platform KPI summaries & CSV-formula-injection-safe export (`=`, `+`, `-`, `@` escaped). | Functional test verifies CSV sanitization & totals. |
| **`U-53`** | `TASK-038`, `TASK-039`, `TASK-040`, `TASK-041`, `TASK-042` (`TD-01`, `TD-04`, `TD-06`, `TD-07`, `OPS-06`) | Parallel | Prettier/ESLint files, `nuxt.config.ts` (`dev.sourcemap.css`), `MainActivity.java` -> `app/nobati/mobile/`, remove tracked `.log`/`.xml` artifacts, `.nvmrc` | Fix all lint errors, replace deprecated `css.devSourcemap`, clean legacy `vaqtino`/`وقتی‌نو` remnants, untrack logs/XMLs, pin Node version. | `npm run lint` exits `0` in both repos; `git ls-files '*.log'` empty. |

*(Note: Units `U-01`–`U-53` map 1-to-1 or cleanly aggregate `TASK-001`–`TASK-053` across Phases `M0`–`M6`.)*

---

## 5. Parallel Execution Schedule for AI Coding Agents

```text
Wave 1 (M0 Core Fixes — Safe 6-Way Parallel):
  Agent A: U-01 (frontend login/otp.vue TS fix)
  Agent B: U-02 (backend AuthService.verifyOtp atomic lock)
  Agent C: U-03 (backend Payment IDOR + Migration 021)
  Agent D: U-04 (backend Employee view DTO + ownerUserId/History auth)
  Agent E: U-05 (backend fakeCheckout XSS + CORS)
  Agent F: U-09 (backend/frontend npm audit upgrades)

Wave 2 (M0 Guards & SSR — Safe 3-Way Parallel):
  Agent A: U-06 (backend fail-closed env/provider guards)     [after U-05]
  Agent B: U-07 + U-08 (frontend prod build guard + SSR fix) [after U-01]
  Agent C: U-10 (AUTH_MODE=dual cookie/Bearer auth)          [after U-02, U-07]

Wave 3 (M1 Customer & Owner Panels — Safe Multi-Lane Parallel):
  Agent A: U-11 (payment retry UI + PRICE_CHANGED)           [after U-03]
  Agent B: U-12 (Privacy/Terms + DELETE /users/me)           [after U-01]
  Agent C: U-13 + U-14 (BookingService/Availability fixes)   [after U-03]
  Agent D: U-16 (Owner Business Create/Edit UI + API)        [after U-01]
  Agent E: U-17 + U-18 + U-19 (Perf, Search, MinIO/OTP rate) [after U-06, U-08]
  Agent F: U-20 (business_members unification)               [after U-04]
  Then:    U-15 (Home bell + Owner Booking Management)       [after U-13]

Wave 4 (M2 Employee Panel + Activity/Audit Foundations):
  Agent A: U-21 -> U-22 (Employee Workspace Backend -> Frontend + Invite UI) [after U-20]
  Agent B: U-23 -> U-24 -> U-25 (Admin RBAC/Pagination [022] -> Activity/Seq [023] -> Immutable Audit [024]) [sequential migrations]

Wave 5 (M3 Centralized Admin Panel):
  Agent A: U-26 (Admin Users + Timeline APIs)                [after U-25]
  Agent B: U-27 + U-28 (Admin Businesses + Employees APIs)   [after U-25]
  Agent C: U-29 (Categories + Professions [025])             [after U-25]
  Agent D: U-30 (Bookings + Services + Payments + Audit)     [after U-25]
  Agent E: U-31 (Admin Layout & DataTable UI Kit)            [after U-23]
  Then:    U-32 + U-33 (All Admin Frontend Pages)            [after U-26..U-31]

Wave 6 (M4 Commercial, Content, Support & Dev Parity):
  Sequential Migrations: U-34 ([026] Campaigns/Discounts/Packages) -> U-36 ([027] Notifications/Reviews/Support/Config)
  Parallel UIs/Dev:      U-35 (Campaign/Discount UI), U-37 (Support/Review/Config UI), U-38 (Dev Mock Provider upgrades)

Wave 7 (M5 Release Gate):
  Agent A: U-39 (Docker + Worker + CI) + U-40 (Security headers)
  Agent B: U-41 (Android signing/R8/Back/allowBackup) -> U-42 (9/9 Android device tests)
  Owner:   U-43 (Cafe Bazaar / Myket Zarinpal policy & store assets)

Wave 8 (M6 Post-MVP Hardening & Hygiene):
  Parallel: U-44 through U-53 (Migration 028 sequential only for U-46)
```

---

## 6. Milestone Exit Gates (Release Checkpoints)

| Milestone | Gate Criteria (Must Pass Before Moving to Next Milestone / Releasing) |
|---|---|
| **Gate M0** | `frontend` `typecheck`/`build`/`generate:mobile` pass; `npm audit --omit=dev` 0 crit/high; `NODE_ENV=production` crashes on fake/missing providers; concurrent OTP & payment IDOR tests pass against PostgreSQL; zero `[NUXT_E1001]` SSR warnings. |
| **Gate M1** | Customer booking, payment retry, `PRICE_CHANGED`, legal pages, & `DELETE /users/me` pass E2E; Owner create/edit business, edit employee, & booking management pass E2E; `<=6` SQL queries on `/availability/range`. |
| **Gate M2** | Zero `<AppPlaceholderPage>` in `/employee/*`; Employee invite->accept->schedule->complete E2E green with RBAC isolation; `registration_seq` monotonic; `user_activity_events` & immutable `admin_audit_events` verified in Postgres. |
| **Gate M3** | Full `/admin/*` backend & frontend operational across Users (with timeline), Businesses, Employees, Categories, Professions, Bookings (conflict checks), Services, All Payments, and Audit Logs with server-side pagination/search/filter/sort. |
| **Gate M4** | "First 100 users" (`registration_seq <= 100`) dry-run & campaign grant verified; promo codes, packages, notifications, reviews, support tickets, banners, & settings live; Dev fake-checkout simulates `OK`, `NOK`, `verify-fail`, and `needs_refund`. |
| **Gate M5 (V1 GO)** | Full CI pipeline green (0 skipped tests); 60s `jobs:process` worker active; Android release `.aab` & `.apk` signed/R8-minified; **9/9** `android-device-flows.mjs` pass on emulator; Privacy/Terms/Account Deletion & Zarinpal store policy verified. |
