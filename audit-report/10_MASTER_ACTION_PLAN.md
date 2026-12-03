# 10 — Master Action Plan (Updated for Mandatory V1 Scope)

Every task below is structured for direct handoff to an engineering or AI coding agent without re-auditing. Tasks reference canonical Finding IDs from Reports `01`–`15`.

**Total Tasks**: **53** (`P0`: 20 | `P1`: 17 | `P2`: 11 | `P3`: 5)

---

## P0 — Mandatory V1 Release Blockers (Must Complete Before Any Public Web or Store Release)

### `TASK-001` — Fix `login/otp.vue` `UPinInput` TypeScript Build Blocker (`FE-09`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `frontend/app/pages/login/otp.vue`
- **Description**: Update `verify(value?: (number | undefined)[])` at lines 54–69 so `@complete="verify"` on line 122 matches Nuxt UI `UPinInput`'s emitted `(number | undefined)[]` signature cleanly, normalizing `digits = (value ?? code.value).filter((d): d is number => d !== undefined).join('')`.
- **Acceptance criteria**: `npm run typecheck`, `npm run build`, and `npm run generate:mobile` all exit `0`.
- **Verification steps**: Run `cd frontend && npm run typecheck && npm run build && CAPACITOR_BUILD=1 NUXT_PUBLIC_API_MODE=api npm run generate:mobile`.

### `TASK-002` — Make `AuthService.verifyOtp` Atomic & Transactional (`SEC-01`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/app/services/auth/auth_service.ts`, `backend/tests/functional/auth_booking.spec.ts`
- **Description**: Wrap `verifyOtp` challenge lookup, expiry/attempt/consumed checks, attempt increment, and `consumedAt` update inside `db.transaction` using `.forUpdate()` on `OtpChallenge`. Move `User.accessTokens.create` after successful atomic consumption.
- **Acceptance criteria**: Parallel `verify-otp` requests with valid OTP mint at most 1 session; parallel invalid guesses cap strictly at `maxAttempts = 5`.
- **Verification steps**: Add and execute concurrent `Promise.all` functional test in `backend/tests/functional/` against PostgreSQL.

### `TASK-003` — Fix `PaymentService.initiate` IDOR, DB Idempotency Scope, Pre-Payment Guards & Retry URL (`SEC-02`, `DB-01`, `BE-07`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `M` | **Dependencies**: None
- **Affected files**: `backend/app/services/payments/payment_service.ts`, `backend/app/services/payments/zarinpal_gateway.ts`, new migration `backend/database/migrations/1730000000021_scope_payment_idempotency.ts`, `backend/tests/functional/booking_payment.spec.ts`
- **Description**:
  1. Scope `initiate()` idempotency check to `.where('user_id', userId).where('idempotency_key', idempotencyKey)` and verify `existing.bookingId === bookingId`.
  2. Lock `Booking` with `.forUpdate()` inside `db.transaction`; assert `booking.status === 'pending'`, `booking.paymentStatus === 'pending'`, `booking.priceToman > 0`, and `!holdExpired`.
  3. Alter `payments` unique index from `(idempotency_key)` to `(user_id, idempotency_key)` and add partial unique indexes on `booking_id` for active (`initiated`/`redirecting`) and `paid` payments.
  4. Update `paymentUrlFor(existing)` to return gateway StartPay / `fake-checkout` URL rather than callback URL.
- **Acceptance criteria**: User B reusing User A's `idempotencyKey` cannot view User A's payment; cancelled/expired/free bookings fail initiation; idempotent retry returns checkout URL; concurrent initiations cannot create two active payments.
- **Verification steps**: Run new functional tests covering cross-user key reuse, expired hold, concurrent initiate, and idempotent retry URL.

### `TASK-004` — Include `firstName`, `lastName`, `phone`, `userId` in `EmployeeManagementService.view()` (`BE-05`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/app/services/owner/employee_management_service.ts`, `backend/tests/functional/owner_employees.spec.ts`
- **Description**: Extend `EmployeeManagementService.view()` (used strictly by authenticated owner endpoints) to include `firstName`, `lastName`, `phone`, `userId`, `createdAt`, and `updatedAt`, leaving public `toBookableEmployeeDto` stripped.
- **Acceptance criteria**: `GET/POST/PATCH /owner/businesses/:id/employees` returns full `ManagedEmployee` shape expected by `frontend/app/types/employee.ts`; `/owner/business/:id/employees/:empId/edit` pre-fills and saves in `api` mode.
- **Verification steps**: Functional API test + Playwright `api` mode edit-employee test.

### `TASK-005` — Eliminate Reflected XSS in `fakeCheckout` & Fail-Closed Production CORS (`SEC-03`, `SEC-04`)
- **Priority**: `P0` | **Severity**: `HIGH` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/app/controllers/payments_controller.ts`, `backend/config/cors.ts`, `backend/start/env.ts`
- **Description**:
  1. HTML-escape `authority` in `PaymentsController.fakeCheckout` and return `404` whenever `env.get('NODE_ENV') === 'production'`.
  2. Change `config/cors.ts` so unset `CORS_ORIGINS` rejects cross-origin requests in production (`origin: false` or explicit allowlist; require `CORS_ORIGINS` when `NODE_ENV=production`) instead of `origin: true` + `credentials: true`.
- **Acceptance criteria**: `<script>` in `Authority` renders escaped; `Origin: https://evil.example` receives no `Access-Control-Allow-Origin` in production mode.
- **Verification steps**: Automated unit/functional HTTP assertions on `fake-checkout` and CORS preflight headers.

### `TASK-006` — Strip `ownerUserId` from Public Business DTO & Lock Down `HistoryController` (`SEC-05`)
- **Priority**: `P0` | **Severity**: `HIGH` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/app/transformers/domain_transformers.ts`, `backend/app/controllers/history_controller.ts`, `backend/start/routes.ts`
- **Description**: Remove `ownerUserId` from `toBusinessDto` (move to owner/admin transformers only). Add `middleware.auth()` to `/services/:id/history-snapshot` and `/employees/:id/history-snapshot` and restrict visibility to users with a booking referencing that entity (or embed snapshots inline in all booking DTOs and deprecate standalone endpoints).
- **Acceptance criteria**: Public `/businesses*` responses never contain `ownerUserId`; unauthenticated `/history-snapshot` requests return `401`.
- **Verification steps**: Functional tests on `/businesses` and `/services/:id/history-snapshot`.

### `TASK-007` — Add "Pay Now / Resume Payment" UI & Fix `PRICE_CHANGED` Loop (`FE-02`, `FE-03`)
- **Priority**: `P0` | **Severity**: `HIGH` | **Effort**: `M` | **Dependencies**: `TASK-003`
- **Affected files**: `frontend/app/pages/bookings/[id]/index.vue`, `frontend/app/pages/booking/success.vue`, `frontend/app/pages/booking/index.vue`, `frontend/app/types/booking.ts`
- **Description**:
  1. Display `paymentStatus` on `bookings/[id]/index.vue` and add a "تکمیل پرداخت" button on both `bookings/[id]` and `booking/success` whenever `status === 'pending' && paymentStatus === 'pending'` and `holdExpiresAt` has not elapsed.
  2. In `booking/index.vue`, when `bookings.create` returns `PRICE_CHANGED` with `suggestedPrice`, update the displayed/submitted booking price (and refresh service cache) so the user's next tap submits the new price cleanly.
- **Acceptance criteria**: Abandoned payment can be resumed from `/bookings/:id`; mid-flow price change resolves on confirmation without infinite loop.
- **Verification steps**: Playwright E2E scenarios for payment retry and mid-flow price change.

### `TASK-008` — Implement Privacy Policy, Terms of Service, & Account Deletion Flow (`AND-05`, `FEAT-05`, `FEAT-06`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `L` | **Dependencies**: Owner-approved legal text
- **Affected files**: `frontend/app/pages/legal/privacy.vue`, `frontend/app/pages/legal/terms.vue`, `frontend/app/pages/login/index.vue`, `frontend/app/pages/settings.vue`, `frontend/app/pages/profile/index.vue`, `backend/app/controllers/users_controller.ts`, `backend/app/services/users/profile_service.ts`, `backend/start/routes.ts`
- **Description**:
  1. Add `/legal/privacy` and `/legal/terms` routes (plus hosted URLs for store forms) and link them cleanly from `/login` and `/settings`.
  2. Implement `DELETE /users/me` (anonymizing PII, revoking all `auth_access_tokens`, enforcing live-booking/owner safeguards, deleting avatar, emitting `user.account_deleted` event) and expose "حذف حساب کاربری" with destructive confirmation in `/settings` or `/profile`.
- **Acceptance criteria**: Tapping privacy/terms on `/login` opens readable Persian legal pages; authenticated user can delete/anonymize account and is logged out with tokens revoked.
- **Verification steps**: Backend functional test for `DELETE /users/me` + frontend UI flow check.

### `TASK-009` — Fix Home Bell Button & Build Owner Booking Management (`FE-01`, `FEAT-21`, `AND-07`)
- **Priority**: `P0` | **Severity**: `HIGH` | **Effort**: `L` | **Dependencies**: None
- **Affected files**: `frontend/app/components/customer/CustomerHomeHeader.vue`, `frontend/app/pages/owner/business/[businessId]/manage.vue`, `frontend/app/pages/owner/business/[businessId]/bookings/` (new), `backend/app/controllers/owner_bookings_controller.ts` (new), `backend/app/services/owner/owner_booking_service.ts` (new), `backend/start/routes.ts`
- **Description**:
  1. Fix `CustomerHomeHeader.vue` bell button (link to `/notifications`, remove hardcoded accent dot).
  2. Build Owner Booking Management APIs (`GET /owner/businesses/:id/bookings` with server-side pagination/filter/sort, `POST .../confirm|cancel|complete|no-show` under row locks + audit/activity events) and unlock the Owner Booking Management screens in `manage.vue` and `OwnerQuickActions.vue`.
- **Acceptance criteria**: Zero dead buttons; owners can view, filter, confirm, reject, complete, and mark no-show on bookings in `api` mode.
- **Verification steps**: Functional API tests + Playwright owner booking lifecycle E2E test.

### `TASK-010` — Fix Android Hardware Back Button (`system-back.ts`), `allowBackup="false"`, & Release Signing/R8 (`AND-01`, `AND-04`, `FE-07`, `SEC-07`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `M` | **Dependencies**: `TASK-001` + Release keystore from owner
- **Affected files**: `frontend/app/services/native/system-back.ts`, `frontend/android/app/src/main/AndroidManifest.xml`, `frontend/android/app/build.gradle`, `frontend/android/app/proguard-rules.pro`
- **Description**:
  1. Replace `const specifier = '@capacitor/app'; import(/* @vite-ignore */ specifier)` with static `import('@capacitor/app')` guarded by `isNativeShell()`.
  2. Set `android:allowBackup="false"` and tighten `<data android:scheme="nobati" android:host="payments" android:pathPrefix="/return" />` in `AndroidManifest.xml`.
  3. Add Gradle `signingConfigs.release` reading keystore env vars, enable `minifyEnabled true` and `shrinkResources true`, and add ProGuard keep rules for Capacitor + `capacitor-secure-storage-plugin`.
- **Acceptance criteria**: `./gradlew bundleRelease` & `assembleRelease` succeed; hardware Back closes sheets/navigates; `allowBackup="false"` in merged release manifest.
- **Verification steps**: Build release APK with `CAPACITOR_BUILD=1 NUXT_PUBLIC_API_MODE=api` and test on Android emulator/device.

### `TASK-011` — Fix Production Dependency Vulnerabilities & Web Token Cookie Security (`SEC-06`, `SEC-10`)
- **Priority**: `P0` | **Severity**: `HIGH` | **Effort**: `M` | **Dependencies**: None
- **Affected files**: `backend/package.json`, `frontend/package.json`, `frontend/app/services/api/token-store.ts`, `backend/app/controllers/auth_controller.ts`
- **Description**:
  1. Upgrade `@adonisjs/http-server`, `tar`, `cross-spawn`, and affected dependencies in both `backend/` and `frontend/` so `npm audit --omit=dev` has zero critical/high vulnerabilities.
  2. Implement `AUTH_MODE=dual` (`HttpOnly; Secure; SameSite=Lax` cookie for web clients, Bearer Keystore for native Capacitor) OR proxy web requests through Nitro server routes so JS on web cannot read `wq_access_token`.
- **Acceptance criteria**: `npm audit --omit=dev` reports 0 critical/high issues; web `document.cookie` does not expose raw Bearer token.
- **Verification steps**: Run `npm audit --omit=dev` in both dirs; inspect `Set-Cookie` and `document.cookie` in browser after web login.

### `TASK-023` — Implement Owner Business Profile Create/Edit Flow (API + UI) (`FEAT-17`, Report `13`)
- **Priority**: `P0` | **Severity**: `HIGH` | **Effort**: `L` | **Dependencies**: `TASK-044`
- **Affected files**: `backend/app/controllers/owner_controller.ts`, `backend/app/services/owner/owner_service.ts`, `frontend/app/pages/owner/business/[businessId]/info.vue`, `frontend/app/pages/owner/businesses/index.vue`, `frontend/app/pages/owner/businesses/new.vue` (new)
- **Description**: Expose `POST /owner/businesses` (already in backend) in `ApiOwnerService` + create UI (`/owner/businesses/new`), and implement `PATCH /owner/businesses/:id` + edit UI on `info.vue` (`name`, `description`, `phone`, `address`, `cancelMinMinutes`, `paymentMode`, `coverImage`/`gallery`).
- **Acceptance criteria**: Owners can register a business (`pending_review`) and edit approved business details from the Owner Panel.
- **Verification steps**: Functional API + Playwright owner create/edit business test.

### `TASK-043` — Build Complete Mandatory V1 Employee Panel & Invite Acceptance UI (`FEAT-22`, `FEAT-23`, Report `13`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `L` | **Dependencies**: `TASK-019`
- **Affected files**: `backend/app/controllers/employee_workspace_controller.ts` (new), `backend/app/services/employee/employee_workspace_service.ts` (new), `backend/start/routes.ts`, `frontend/app/pages/employee/{index,schedule,bookings,more}.vue`, `frontend/app/pages/invites/index.vue` (new), `frontend/app/services/employee/` (new)
- **Description**: Replace all 4 `<AppPlaceholderPage>` screens in `/employee/*` with live API-backed workspace modules:
  1. Backend `/employee/*` endpoints scoped strictly to `employee.user_id === auth.user.id`: dashboard metrics, effective schedule (business hours + employee override), assigned bookings list (paginated/filtered), booking status transitions (`confirm`, `complete`, `no_show`), and profile summary.
  2. Frontend Employee Dashboard, Schedule viewer, Bookings list/detail/actions, More/Profile page, plus Owner Employee Invite send UI and Invitee Accept UI (`/invites` using `GET /employee-invites/mine` & `POST /employee-invites/:token/accept`).
- **Acceptance criteria**: Zero `<AppPlaceholderPage>` screens remain; employees can accept invites, view schedules, and manage assigned bookings end-to-end in `api` mode.
- **Verification steps**: Backend functional RBAC tests (employee A cannot access employee B's bookings) + Playwright E2E employee journey.

### `TASK-044` — Enforce Fail-Closed Production Environment Guards (`ENV-01`, `ENV-02`, `ENV-03`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `M` | **Dependencies**: None
- **Affected files**: `backend/start/env.ts`, `backend/app/services/sms/sms_factory.ts`, `backend/app/services/payments/zarinpal_gateway.ts`, `backend/app/services/storage/object_storage.ts`, `backend/app/controllers/payments_controller.ts`, `backend/app/controllers/media_controller.ts`, `frontend/nuxt.config.ts`, `frontend/app/layouts/default.vue`
- **Description**:
  1. When `NODE_ENV === 'production'`, throw at boot if `SMS_DRIVER=fake`, `ZARINPAL_DRIVER=fake`, `ZARINPAL_SANDBOX=true` (unless explicit staging flag), `MINIO_DRIVER=fake`, or required `KAVENEGAR_*` / `ZARINPAL_MERCHANT_ID` / `MINIO_*` / `CORS_ORIGINS` / `FRONTEND_URL` are missing. Never silently fall back to fake providers!
  2. Block `/payments/zarinpal/fake-checkout` and `/media/*` with `404` when `NODE_ENV === 'production'`.
  3. Abort `CAPACITOR_BUILD=1` / production `nuxt build` if `NUXT_PUBLIC_API_MODE !== 'api'` or `NUXT_PUBLIC_API_BASE_URL` uses `localhost`/`127.0.0.1`/`http://`. Show a clear persistent dev-mode indicator banner when `apiMode === 'mock'` or sandbox/dev mode is active.
- **Acceptance criteria**: Production server refuses to start with fake/missing provider credentials; production frontend build rejects `mock` mode.
- **Verification steps**: Boot test with `NODE_ENV=production` and empty `ZARINPAL_MERCHANT_ID` (must crash at boot); build `CAPACITOR_BUILD=1` without `NUXT_PUBLIC_API_MODE=api` (must fail).

### `TASK-045` — Add `'admin'` Capability, Granular Admin RBAC, & Standard Pagination Helper (`ADMIN-01`, `ADMIN-02`, `ADMIN-03`, Report `12` §7)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `M` | **Dependencies**: None
- **Affected files**: `backend/app/services/auth/auth_service.ts`, `backend/app/middleware/system_admin_middleware.ts`, `backend/app/utils/pagination.ts` (new), `backend/database/migrations/1730000000023_admin_roles.ts` (new), `frontend/app/types/user.ts`, `frontend/app/config/navigation.ts`
- **Description**:
  1. Serialize `isSystemAdmin` / `{ kind: 'admin', role }` in `AuthService.capabilitiesFor` and `serializeUser` (supporting granular roles: `super_admin`, `ops_support`, `finance_ops`, `moderator`).
  2. Create a centralized backend pagination/search/filter/sort helper (`page`, `perPage` max 100, `search`, `sortBy`, `sortDir`) returning `{ items, meta: { total, page, perPage, lastPage } }`.
- **Acceptance criteria**: `/auth/me` returns admin capability for admins; all admin list endpoints share deterministic paginated response contract.
- **Verification steps**: Unit/functional tests on admin capability serialization and pagination edge cases (`page=0`, `perPage=500`).

### `TASK-046` — Implement User Activity Tracking & Deterministic `registration_seq` (`ACT-01`, `ACT-03`, Report `15`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `L` | **Dependencies**: None
- **Affected files**: New migration `backend/database/migrations/1730000000024_user_activity_and_lifecycle.ts`, `backend/app/models/user_activity_event.ts` (new), `backend/app/services/analytics/activity_service.ts` (new), `backend/app/controllers/analytics_controller.ts` (new), `backend/app/services/auth/auth_service.ts`, `bookings/booking_service.ts`, `payments/payment_service.ts`, `favorites/favorite_service.ts`, `users/profile_service.ts`
- **Description**:
  1. Alter `users` to add `registration_seq BIGSERIAL UNIQUE`, `email`, `status` (`active`|`inactive`|`suspended`), `status_reason`, `suspended_at`, `last_login_at`, `marketing_opt_in`, `marketing_consent_at`, `deleted_at`.
  2. Create `user_activity_events` (`id`, `user_id`, `event_type`, `entity_type`, `entity_id`, `metadata`, `platform`, `ip_hash`, `created_at`) with indexes `(user_id, created_at DESC)` and `(event_type, created_at DESC)`.
  3. Emit sanitized server-side events on registration, login, logout, profile updates, booking lifecycle, payment attempts/success/failure, favorites, and add rate-limited allowlisted `POST /analytics/events` for client discovery/search/category tracking. Never log OTPs, tokens, or credentials!
- **Acceptance criteria**: Every user gets a monotonic `registration_seq`; all core actions appear in `user_activity_events` without any secret leakage.
- **Verification steps**: Execute login -> search -> book -> pay -> logout flow and assert ordered rows in `user_activity_events` with zero secrets.

### `TASK-047` — Harden `AdminAuditEvent` Schema, Redaction & Immutability (`ACT-02`)
- **Priority**: `P0` | **Severity**: `HIGH` | **Effort**: `M` | **Dependencies**: None
- **Affected files**: New migration `backend/database/migrations/1730000000025_harden_admin_audit_events.ts`, `backend/app/models/admin_audit_event.ts`, `backend/app/services/admin/audit_logger.ts` (new)
- **Description**: Add `before_state` (`jsonb`), `after_state` (`jsonb`), `actor_ip`, `user_agent`, `request_id` to `admin_audit_events`; add PostgreSQL trigger preventing `UPDATE` or `DELETE` on `admin_audit_events`; create `AuditLogger.record()` with automatic secret redaction called inside every admin mutation transaction.
- **Acceptance criteria**: Attempting `DELETE`/`UPDATE` on `admin_audit_events` fails at DB level; every admin action writes before/after diffs cleanly.
- **Verification steps**: Migration + functional test attempting `UPDATE` on audit table (must fail) and verifying diff payload on admin edit.

### `TASK-048` — Build Admin Backend APIs — Part 1: Users, Businesses & Employees (`ADMIN-03`–`ADMIN-05`, Report `12`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `L` | **Dependencies**: `TASK-045`, `TASK-046`, `TASK-047`
- **Affected files**: `backend/app/controllers/admin_users_controller.ts` (new), `admin_businesses_controller.ts` (new), `admin_employees_controller.ts` (new), `backend/app/services/admin/*`, `backend/start/routes.ts`
- **Description**: Implement paginated/searchable/filterable/sortable Admin CRUD & lifecycle endpoints:
  - **Users**: list, detail, edit, activate/deactivate/suspend/restore (with self-protection guard!), soft-delete + token revocation, chronological activity timeline (`user_activity_events`), login history, user bookings/payments/packages.
  - **Businesses**: list, create, detail, edit, approve/reject/activate/deactivate/suspend, soft-delete with live-booking safeguard, sub-views for employees, services, schedules, bookings, stats, activity.
  - **Employees**: cross-business list, create, detail, edit, activate/deactivate, assign/reassign businesses, schedules, services, bookings, relationships.
- **Acceptance criteria**: All endpoints enforce `systemAdmin` RBAC, Vine validation, server-side pagination, secret exclusion, and `AdminAuditEvent` recording.
- **Verification steps**: Comprehensive functional tests covering CRUD, pagination, self-suspension block, and audit trail creation.

### `TASK-049` — Build Admin Backend APIs — Part 2: Categories, Professions, Bookings, Services, Payments & Audit (`ADMIN-03`, Report `12`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `L` | **Dependencies**: `TASK-045`, `TASK-047`
- **Affected files**: New migrations (`professions`, `category_professions`, `business_categories` `parent_id`/`is_active`/`image_url`/`deleted_at`), `backend/app/controllers/admin_{categories,professions,bookings,services,payments}_controller.ts` (new), `admin_controller.ts`, `backend/start/routes.ts`
- **Description**:
  1. **Categories**: hierarchical (`parent_id`), ordering (`sort_order`), icon/image, active toggle, safe delete (block/warn if linked to active businesses/services), business & service counts.
  2. **Professions**: create `professions` + `category_professions`, full paginated CRUD + search/filter/status + category linking.
  3. **Bookings**: paginated list filtered by business/employee/customer/date/status, detail with `booking_events` + payment info, conflict/overlap detection endpoint, audited cancel/reschedule.
  4. **Services & Payments & Audit**: paginated cross-platform `/admin/services`, `/admin/payments` (all statuses, not just `needs_refund`), and `/admin/audit` (filtered by actor/action/target/date).
- **Acceptance criteria**: Zero `.limit(100)` unpaginated admin endpoints remain; category edits/deletes never break existing businesses/bookings.
- **Verification steps**: Functional tests for category hierarchy, profession CRUD, booking conflict detection, and paginated audit logs.

### `TASK-050` — Build Complete Admin Panel Web Frontend (`/admin/*`) (`Report 12`)
- **Priority**: `P0` | **Severity**: `CRITICAL` | **Effort**: `L` | **Dependencies**: `TASK-045`, `TASK-048`, `TASK-049`
- **Affected files**: `frontend/app/layouts/admin.vue` (new), `frontend/app/services/admin/*` (new), `frontend/app/pages/admin/{index,audit}.vue`, `admin/users/*`, `admin/businesses/*`, `admin/employees/*`, `admin/categories/*`, `admin/professions/*`, `admin/bookings/*`, `admin/payments/*`, shared paginated data-table/filter components
- **Description**: Build responsive RTL Admin Panel protected by `capability: 'admin'` with consistent server-side pagination, total count, page-size selector, search, multi-filter, sorting, URL query state persistence, empty/loading/error states, confirmation dialogs, and full detail/timeline/CRUD views across all entities in `TASK-048` & `TASK-049`.
- **Acceptance criteria**: Every entity in `12_ADMIN_PANEL_AND_MANAGEMENT_AUDIT.md` is manageable via UI with zero DB intervention; filters persist across pagination & reload.
- **Verification steps**: Playwright E2E admin journey covering login -> user timeline -> business approval -> category/profession CRUD -> booking inspection -> audit log verification.

---

## P1 — High-Impact Reliability, Commercial/Campaign Readiness, & Native Polish

### `TASK-012` — Enforce `employee_services`, Exact `end`, & Booking Horizon in `BookingService` (`BE-01`, `BE-02`, `BE-03`, `DB-03`)
- **Priority**: `P1` | **Severity**: `HIGH` | **Effort**: `M` | **Dependencies**: None
- **Affected files**: `backend/app/services/bookings/booking_service.ts`, `backend/app/controllers/bookings_controller.ts`
- **Description**: Verify `employee_services` membership in `validateInternal`; match exact `s.end === endAt.toUTC().toISO()`; enforce `horizonDays` (`14`); wrap `cancel()` in `db.transaction` + `.forUpdate()`; add Vine validator + `.isValid` + unpaid-hold check on `reschedule()`; lock `businesses` row first inside `create()` & `reschedule()`.
- **Acceptance criteria**: Unassigned employee bookings, altered durations, >14-day bookings, and concurrent mixed `employeeId`/`null` double-bookings fail cleanly.
- **Verification steps**: Concurrency & validation functional tests in `booking_payment.spec.ts`.

### `TASK-013` — Fix Android Location Permissions / Nearby UX & Re-Verify All 9 Android Flows (`AND-03`, `QA-02`)
- **Priority**: `P1` | **Severity**: `HIGH` | **Effort**: `M` | **Dependencies**: `TASK-001`, `TASK-010`
- **Affected files**: `frontend/android/app/src/main/AndroidManifest.xml`, `frontend/app/utils/device-coords.ts`, `frontend/scripts/android-device-flows.mjs`
- **Description**: Add `ACCESS_COARSE_LOCATION` + `@capacitor/geolocation` rationale UX (or replace silent GPS with city/district selection); fix cross-platform paths & ADB commands in `android-device-flows.mjs`; resolve all 5 failing Android flows (`android-run-report.json`).
- **Acceptance criteria**: 9/9 scenarios in `android-device-flows.mjs` pass on Android emulator (`ok: true`).
- **Verification steps**: Run `node frontend/scripts/android-device-flows.mjs` on Android emulator.

### `TASK-014` — Eliminate `[NUXT_E1001]` SSR Context Loss & `booking/index.vue` Top-Level Await (`FE-08`)
- **Priority**: `P1` | **Severity**: `HIGH` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `frontend/app/pages/search.vue`, `frontend/app/pages/dev/design.vue`, `frontend/app/pages/booking/index.vue`, `frontend/app/composables/useBusinessDetails.ts`, `frontend/app/composables/useCustomerDiscovery.ts`, `frontend/app/services/businesses/mock-business-service.ts`
- **Description**: Hoist `useServices()` and `useMockFlags()` synchronously before `await` or inside plugins; `return await navigateTo('/')` in `booking/index.vue`.
- **Acceptance criteria**: Zero `[NUXT_E1001]` warnings during SSR requests; `/business/biz_narenj` SSR renders full business title & content.
- **Verification steps**: `curl` public SSR routes against `nuxt dev` and inspect server stdout/stderr.

### `TASK-015` — Build CI/CD Pipeline, Dockerfiles, & Scheduled `jobs:process` Worker (`OPS-01`, `OPS-02`, `QA-01`, `DB-06`)
- **Priority**: `P1` | **Severity**: `HIGH` | **Effort**: `L` | **Dependencies**: `TASK-001`
- **Affected files**: `.github/workflows/ci.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml`, `backend/commands/process_jobs.ts`
- **Description**: Add `FOR UPDATE SKIP LOCKED` to `jobs:process` and run it on a 60s worker/cron schedule; containerize backend, worker, frontend, Postgres, MinIO; create CI workflow running lint, typecheck, migrations, all backend tests (fail if skipped), frontend tests, builds, and Playwright E2E.
- **Acceptance criteria**: CI pipeline passes with 0 skipped integration/functional suites.
- **Verification steps**: Run `docker compose up --build` and CI checks.

### `TASK-016` — Eliminate Client & Backend N+1 Queries (`FE-04`, `DB-04`, `BE-08`)
- **Priority**: `P1` | **Severity**: `MEDIUM` | **Effort**: `M` | **Dependencies**: None
- **Affected files**: `backend/app/services/availability/availability_query_service.ts`, `bookings/booking_service.ts`, `owner/owner_service.ts`, `owner/service_management_service.ts`, `owner/employee_management_service.ts`, `frontend/app/composables/useCustomerBookings.ts`
- **Description**: Refactor `getDateAvailability` to `<= 6` queries total; embed `businessName`/`categoryName` in booking DTOs; deduplicate lookups in `enrich()`; paginate `listMine()` in SQL; batch owner summary counts.
- **Acceptance criteria**: `/availability/range` runs `<= 6` SQL queries; `/bookings` triggers 2 HTTP calls instead of `4 × N`.
- **Verification steps**: Inspect `DB_DEBUG=true` logs and browser Network panel.

### `TASK-017` — Filter Same-Day Elapsed Slots & Validate Availability Query Dates (`BE-04`)
- **Priority**: `P1` | **Severity**: `MEDIUM` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/app/controllers/businesses_controller.ts`, `backend/app/services/availability/availability_query_service.ts`
- **Description**: Validate `YYYY-MM-DD` query params (`422` on bad format, max 31 days); filter out slots with `start <= nowInTimezone` when `date === todayKey`.
- **Acceptance criteria**: Past hours on today's date are unbookable; bad date params return `422`.
- **Verification steps**: Functional tests for mid-day availability and invalid date params.

### `TASK-018` — Fix `AvailabilityManagementService` Empty Intervals & PK `id` Mutation (`BE-06`)
- **Priority**: `P1` | **Severity**: `MEDIUM` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/app/services/owner/availability_management_service.ts`
- **Description**: Reject `enabled: true` with `intervals: []` (`422`); stop passing `id: newId()` into update branch of `updateOrCreate`.
- **Acceptance criteria**: Existing schedule row `id` never mutates; empty enabled days return `422`.
- **Verification steps**: Functional test saving schedule twice.

### `TASK-019` — Synchronize or Retire `business_members` Table (`DB-02`, `TD-08`)
- **Priority**: `P1` | **Severity**: `HIGH` | **Effort**: `M` | **Dependencies**: Product decision O6
- **Affected files**: `backend/app/services/auth/auth_service.ts`, `owner/owner_access.ts`, `owner/employee_management_service.ts`, `owner/employee_invite_service.ts`
- **Description**: Clean up `business_members` in `unlinkAccount`, unify `capabilitiesFor`/`OwnerAccess` with `business_members` (or remove unused writes), and retire legacy `EMPLOYEE_LINK_ENABLED` direct-phone link once invite UI ships (`TASK-043`).
- **Acceptance criteria**: Zero orphaned `business_members` rows; single unified employee-linking lifecycle.
- **Verification steps**: Functional test inviting, accepting, and unlinking employee.

### `TASK-020` — Fix `AppException.retryAfter` & `AdminService` Status Validation (`BE-07`, `BE-08`)
- **Priority**: `P1` | **Severity**: `MEDIUM` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/app/exceptions/app_exception.ts`, `backend/app/services/admin/admin_service.ts`, `backend/app/controllers/admin_controller.ts`
- **Description**: Emit `Retry-After` header and `error.retryAfter` on `429`; validate `?status=` via Vine enum.
- **Acceptance criteria**: `429` includes `Retry-After`; invalid status returns `422`.
- **Verification steps**: Functional tests for rate-limit header and invalid filter.

### `TASK-021` — Harden `MinioObjectStorage` & `ProfileService` Image Uploads (`BE-09`, `SEC-08`, `OPS-05`)
- **Priority**: `P1` | **Severity**: `MEDIUM` | **Effort**: `M` | **Dependencies**: None
- **Affected files**: `backend/app/services/storage/minio_storage.ts`, `object_storage.ts`, `users/profile_service.ts`, `backend/start/routes.ts`
- **Description**: Reset `ensureBucketPromise` on error; configure/document public-read bucket policy or proxy; verify magic bytes + strip EXIF via image re-encoding; rate-limit avatar uploads.
- **Acceptance criteria**: Transient MinIO errors self-recover; spoofed images fail `422`; uploaded avatars strip EXIF.
- **Verification steps**: Upload spoofed `.jpg` and real JPEG with EXIF; test MinIO recovery.

### `TASK-022` — Harden OTP `verify-otp` Rate Limiting & SMS Quota Ordering (`SEC-09`)
- **Priority**: `P1` | **Severity**: `MEDIUM` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/app/services/auth/auth_service.ts`, `backend/start/routes.ts`
- **Description**: Add per-IP / per-phone rate limit on `POST /auth/verify-otp`; do not consume request quota when SMS provider fails.
- **Acceptance criteria**: Brute-force across `requestId`s hits `429`; SMS outage doesn't lock user quota.
- **Verification steps**: Functional tests for `verify-otp` throttling and SMS failure.

### `TASK-024` — Fix Search `sort=nearest` & Pagination (`FE-05`)
- **Priority**: `P1` | **Severity**: `MEDIUM` | **Effort**: `M` | **Dependencies**: None
- **Affected files**: `frontend/app/composables/useSearch.ts`, `frontend/app/pages/search.vue`, `backend/app/services/businesses/business_discovery_service.ts`
- **Description**: Load `listNearby` when `sort === 'nearest' || filters.nearbyOnly`; implement server-side sort, rating filter, and pagination UI.
- **Acceptance criteria**: Nearest sort works standalone; >50 businesses paginate cleanly.
- **Verification steps**: Seed >50 businesses and verify page 2 + nearest sort in Playwright.

### `TASK-025` — Enforce Security Headers & `NUXT_PUBLIC_API_MODE` Safety (`OPS-03`, `SEC-11`)
- **Priority**: `P1` | **Severity**: `MEDIUM` | **Effort**: `S` | **Dependencies**: `TASK-044`
- **Affected files**: `backend/start/kernel.ts`, `frontend/nuxt.config.ts`
- **Description**: Add baseline HTTP security headers (`X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors`, CSP) across API and Nuxt SSR responses.
- **Acceptance criteria**: Security headers verified on `/health` and `/`.
- **Verification steps**: Inspect `curl -I` response headers.

### `TASK-026` — Confirm Zarinpal Marketplace Policy & Prepare Cafe Bazaar / Myket Store Assets (`AND-06`, `AND-07`)
- **Priority**: `P1` | **Severity**: `HIGH` | **Effort**: `M` | **Dependencies**: `TASK-008`, `TASK-010`, Owner input
- **Affected files**: External store assets, `frontend/android/app/build.gradle` (`versionCode`/`versionName`)
- **Description**: Confirm Zarinpal PSP eligibility for physical bookings in Cafe Bazaar & Myket panels, complete Enamad/KYC, prepare Persian RTL store screenshots/copy, and set release versioning.
- **Acceptance criteria**: Marketplace policy & KYC sign-off + complete store metadata package.
- **Verification steps**: Pre-submission checklist sign-off.

### `TASK-051` — Build Packages, Discounts, & Deterministic Campaign/Segmentation Architecture (`ACT-03`, Report `12`, Report `15`)
- **Priority**: `P1` | **Severity**: `HIGH` | **Effort**: `L` | **Dependencies**: `TASK-046`, `TASK-050`
- **Affected files**: New migrations (`packages`, `user_packages`, `discounts`, `campaigns`, `campaign_executions`), `backend/app/services/campaigns/*`, `backend/app/controllers/admin_campaigns_controller.ts`, `frontend/app/pages/admin/{campaigns,discounts,packages}.vue`
- **Description**:
  1. Implement deterministic user segmentation queries (`registration_seq <= 100`, signup date window, zero bookings, first booking completed, active/inactive, package ownership, `marketing_opt_in`).
  2. Implement `packages` / `user_packages`, `discounts` (promo codes with validation at booking/payment), and `campaigns` with mandatory admin dry-run preview + explicit approval + `campaign_executions` audit log.
- **Acceptance criteria**: Admin can preview "first 100 registered users" deterministically, approve a free-package campaign, grant entitlements once per user, and apply promo codes safely.
- **Verification steps**: Functional tests for deterministic `registration_seq` cohorting, idempotent campaign grant execution, and discount calculation.

### `TASK-052` — Build Admin & App Modules for Notifications, Reviews, Support/Feedback, Banners & Platform Config (`Report 12`, `Report 13`)
- **Priority**: `P1` | **Severity**: `HIGH` | **Effort**: `L` | **Dependencies**: `TASK-045`, `TASK-047`, `TASK-050`
- **Affected files**: New migrations (`notifications`, `reviews`, `support_tickets`, `banners`, `platform_settings`), `backend/app/controllers/*`, `frontend/app/pages/{notifications,support}.vue`, `frontend/app/pages/admin/{reviews,support,banners,settings}.vue`
- **Description**: Replace `UnavailableNotificationService` / `UnavailableReviewService` stubs with real DB-backed APIs and Admin moderation/configuration UI (notifications inbox + admin broadcast/templates, booking reviews + moderation + owner reply, support/feedback tickets, home banners, and dynamic `platform_settings`).
- **Acceptance criteria**: Customers can submit post-booking reviews, view real notifications, and open support tickets; admins moderate/configure all via `/admin/*`.
- **Verification steps**: Functional API + Playwright tests across customer, owner, and admin flows.

### `TASK-053` — Upgrade Dev/Mock Providers (`ENV-04`)
- **Priority**: `P1` | **Severity**: `MEDIUM` | **Effort**: `M` | **Dependencies**: `TASK-003`, `TASK-044`
- **Affected files**: `backend/app/services/payments/zarinpal_gateway.ts`, `backend/app/controllers/payments_controller.ts`, `backend/app/services/sms/sms_provider.ts`
- **Description**: Persist `FakeZarinpalGateway` state in dev DB/table (or tmp store) so restarts don't drop active authorities; add dev-checkout simulation buttons for `verify-fail` and `needs_refund`; log dev OTP to logger in `development` mode when `FAKE_OTP_CODE` is unset (never in `production`).
- **Acceptance criteria**: Full happy, cancel, verify-fail, and `needs_refund` journeys are testable in dev without real money or SMS.
- **Verification steps**: Run dev checkout simulation flows end-to-end against local Postgres.

---

## P2 — Observability, Indexing, Coverage & Polish

### `TASK-027` — Add `/ready` Probe, Structured Logging, & `needs_refund` Ops Alerting (`OPS-04`)
- **Priority**: `P2` | **Severity**: `MEDIUM` | **Effort**: `M` | **Dependencies**: None
- **Affected files**: `backend/start/routes.ts`, `backend/app/services/payments/payment_service.ts`
- **Description**: Add `GET /ready` checking Postgres + MinIO; add request correlation IDs, Sentry/error tracking hooks, and alert emission on `needs_refund`.
- **Acceptance criteria**: `/ready` returns `503` if DB is unreachable; `needs_refund` triggers structured alert.
- **Verification steps**: Functional test for `/ready` and alert hook.

### `TASK-028` — Harden Payment `callback?Status=NOK` Against Unauthenticated Cancellation (`SEC-14`)
- **Priority**: `P2` | **Severity**: `LOW` | **Effort**: `S` | **Dependencies**: `TASK-007`
- **Affected files**: `backend/app/services/payments/payment_service.ts`
- **Description**: On `Status=NOK`, mark the payment attempt failed without prematurely cancelling the booking while `holdExpiresAt` remains valid, allowing user retry on `/bookings/:id`.
- **Acceptance criteria**: User cancelling Zarinpal can retry payment until hold expires.
- **Verification steps**: Functional test for `NOK` callback followed by successful retry.

### `TASK-029` — Add Composite DB Indexes & `CHECK` Constraints (`DB-05`)
- **Priority**: `P2` | **Severity**: `LOW` | **Effort**: `S` | **Dependencies**: PostgreSQL in CI
- **Affected files**: New migration `backend/database/migrations/1730000000026_add_indexes_and_checks.ts`
- **Description**: Add composite indexes on `bookings`, `otp_challenges`, and `CHECK` constraints (`concurrent_capacity >= 1`, `duration_minutes >= 5`, `price_toman >= 0`, `start_at < end_at`).
- **Acceptance criteria**: Migration applies cleanly up/down; `EXPLAIN` uses index scans.
- **Verification steps**: Run `node ace migration:run` & `rollback`.

### `TASK-030` — Unify Booking Policy Constants From Backend DTO (`TD-03`)
- **Priority**: `P2` | **Severity**: `MEDIUM` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/app/transformers/domain_transformers.ts`, `frontend/app/config/booking-policy.ts`, `frontend/app/composables/useCustomerBookings.ts`
- **Description**: Expose `cancelMinMinutes`, `paymentMode`, and `horizonDays` in business/booking DTOs and use them dynamically on frontend.
- **Acceptance criteria**: Custom `cancel_min_minutes` reflects immediately in UI.
- **Verification steps**: Unit + functional test with custom `cancel_min_minutes = 240`.

### `TASK-031` — Fix `MainSeeder` Service-Employee Link & Local Seed Media (`BE-10`)
- **Priority**: `P2` | **Severity**: `LOW` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/database/seeders/main_seeder.ts`
- **Description**: Insert `employee_services` link in seeder and replace external Unsplash URLs with local assets.
- **Acceptance criteria**: Seeded business shows selectable employee in Step 2 and loads images offline.
- **Verification steps**: `node ace db:seed` + inspect `/businesses/:id/employees`.

### `TASK-032` — Expand Backend & Frontend Test Coverage (`QA-03`)
- **Priority**: `P2` | **Severity**: `MEDIUM` | **Effort**: `L` | **Dependencies**: `TASK-015`
- **Affected files**: `backend/tests/functional/*`, `frontend/tests/unit/*`, `frontend/tests/e2e/*`
- **Description**: Add unit/integration/concurrency tests for `validation.ts`, `useBookingFlow`, `useEmployeeForm`, admin RBAC/pagination, user activity logging, and double-booking races.
- **Acceptance criteria**: Regression tests pass in CI with 0 silent skips.
- **Verification steps**: `npm test` in both `backend/` and `frontend/`.

### `TASK-033` — Persist `useRecentlyViewed` in `localStorage` & Fix Minor UI Issues (`FE-06`, `FE-09`)
- **Priority**: `P2` | **Severity**: `LOW` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `frontend/app/composables/useRecentlyViewed.ts`, `frontend/nuxt.config.ts`, `frontend/app/components/app/AppHeader.vue`, `frontend/app/pages/bookings/[id]/reschedule.vue`, `frontend/app/pages/owner/business/[businessId]/index.vue`
- **Description**: Persist `wq:recently-viewed` in `localStorage`; remove `user-scalable=no`; pass `:src="user.avatarUrl"` in `AppHeader.vue`; add `{ replace: true }` in `reschedule.vue`; update stale Phase 8 copy.
- **Acceptance criteria**: Recently viewed survives reload; pinch-zoom works; avatar shows in `AppHeader`.
- **Verification steps**: Playwright & manual check across `/`, `/profile`, `/bookings/:id/reschedule`.

### `TASK-034` — Document & Automate MinIO / PostgreSQL Backup & Restore (`OPS-05`)
- **Priority**: `P2` | **Severity**: `MEDIUM` | **Effort**: `M` | **Dependencies**: `TASK-015`
- **Affected files**: `docs/DEPLOYMENT.md` (new), backup scripts
- **Description**: Document and script automated `pg_dump` + MinIO backup/restore verification and TLS termination for `MINIO_PUBLIC_URL`.
- **Acceptance criteria**: Verified backup/restore drill restores DB and avatars.
- **Verification steps**: Execute restore drill on staging instance.

### `TASK-035` — Verify `targetSdk 36` Edge-to-Edge Safe-Area Insets on Android 15/16 (`AND-04`)
- **Priority**: `P2` | **Severity**: `MEDIUM` | **Effort**: `S` | **Dependencies**: `TASK-010`
- **Affected files**: `frontend/android/app/src/main/res/values/styles.xml`, `frontend/app/assets/css/main.css`
- **Description**: Verify status/navigation bar insets on Android 15/16 (API 35/36) emulator where edge-to-edge is enforced.
- **Acceptance criteria**: Zero UI overlap with system bars on API 34 and API 36.
- **Verification steps**: Screenshot & UI dump verification on API 36 emulator.

### `TASK-036` — Reconcile Obsolete Docs & Clean Up Dead Configs (`TD-02`, `TD-05`, `ENV-05`)
- **Priority**: `P2` | **Severity**: `MEDIUM` | **Effort**: `M` | **Dependencies**: `TASK-011`
- **Affected files**: `frontend/docs/waqtino-backend-data-specification.md`, `frontend/nuxt.config.ts`, `backend/.env.example`, `backend/start/env.ts`
- **Description**: Remove/archive obsolete Prisma/Mongo doc, remove dead `apiInternalBaseUrl` or implement Nitro `/api` proxy, and align `.env.example` with supported config.
- **Acceptance criteria**: Zero doc/env contradictions.
- **Verification steps**: Diff docs vs `start/env.ts` & `nuxt.config.ts`.

### `TASK-037` — Add Admin Operational Exports (CSV) & Platform KPI Reporting (`Report 12`)
- **Priority**: `P2` | **Severity**: `MEDIUM` | **Effort**: `M` | **Dependencies**: `TASK-048`–`TASK-050`
- **Affected files**: `backend/app/controllers/admin_reports_controller.ts` (new), `frontend/app/pages/admin/reports.vue` (new)
- **Description**: Provide operational booking/revenue/refund/cohort summary reports and formula-injection-safe CSV exports for finance & ops teams.
- **Acceptance criteria**: Admins can view date-ranged operational KPIs and download sanitized CSVs.
- **Verification steps**: Functional test asserting CSV cell escaping (`=`, `+`, `-`, `@`) and totals accuracy.

---

## P3 — Code Hygiene & Technical Debt Cleanup

### `TASK-038` — Fix Backend Prettier & Frontend ESLint Errors (`TD-04`, `QA-04`)
- **Priority**: `P3` | **Severity**: `LOW` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/app/controllers/payments_controller.ts`, `backend/app/services/payments/payment_service.ts`, `backend/tests/unit/zarinpal_gateway.spec.ts`, `frontend/scripts/android-*.mjs`
- **Description**: Fix 4 backend Prettier errors and 9 frontend ESLint errors + Windows-hardcoded paths.
- **Acceptance criteria**: `npm run lint` exits `0` in both `backend/` and `frontend/`.
- **Verification steps**: Run `cd backend && npm run lint && cd ../frontend && npm run lint`.

### `TASK-039` — Update Deprecated `css.devSourcemap` in `nuxt.config.ts` (`TD-04`)
- **Priority**: `P3` | **Severity**: `LOW` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `frontend/nuxt.config.ts`
- **Description**: Replace `css.devSourcemap` with `dev.sourcemap.css`.
- **Acceptance criteria**: Zero deprecation warnings during `nuxt dev`/`build`.
- **Verification steps**: Run `npm run build` and check output.

### `TASK-040` — Move `MainActivity.java` to `app/nobati/mobile/` & Clean `vaqtino` Remnants (`AND-02`, `TD-01`)
- **Priority**: `P3` | **Severity**: `LOW` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `frontend/android/app/src/main/java/app/vaqtino/mobile/MainActivity.java`, `backend/vaqtino.code-workspace`, `frontend/app/pages/dev/design.vue`
- **Description**: Relocate `MainActivity.java` to `app/nobati/mobile/MainActivity.java`, rename/remove `vaqtino.code-workspace`, and replace `"وقتی‌نو"` in `dev/design.vue` with `"نوبتی"`.
- **Acceptance criteria**: Java path matches package declaration; zero legacy brand strings in UI/workspace.
- **Verification steps**: Repo grep + Gradle build.

### `TASK-041` — Remove Tracked Logs & Emulator XML Dumps From Git (`OPS-06`, `SEC-13`, `TD-06`)
- **Priority**: `P3` | **Severity**: `LOW` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `backend/.dev-server.*.log`, `backend/server_*.log`, `frontend/android-run-report.json`, `frontend/android-ui*.xml`, `.gitignore`
- **Description**: Untrack committed log/XML/report files and add ignore patterns to `.gitignore`.
- **Acceptance criteria**: `git ls-files '*.log' 'frontend/android-ui*.xml'` is empty.
- **Verification steps**: `git status` and `git ls-files`.

### `TASK-042` — Pin Node.js Engine Version Across Repo (`TD-07`)
- **Priority**: `P3` | **Severity**: `LOW` | **Effort**: `S` | **Dependencies**: None
- **Affected files**: `.nvmrc` (new), `backend/package.json`, `frontend/package.json`
- **Description**: Add `.nvmrc` and `"engines"` aligned across packages and CI.
- **Acceptance criteria**: `npm ci` runs with zero `EBADENGINE` warnings on the pinned Node version.
- **Verification steps**: Run `npm ci` on target Node version.
