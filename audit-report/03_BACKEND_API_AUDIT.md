# 03 — Backend & API Audit (`backend/`)

This audit covers the AdonisJS 6 + TypeScript + Lucid ORM + PostgreSQL + VineJS backend (`backend/`).

## 1. Build, Typecheck, Lint & Test Execution Summary

| Check | Exact Command | Exit Code | Result | Evidence |
|---|---|---|---|---|
| Typecheck | `cd backend && npm run typecheck` | `0` | **PASS** | Zero TypeScript errors |
| Build | `cd backend && npm run build` | `0` | **PASS** | Compiled cleanly to `build/` |
| Lint | `cd backend && npm run lint` | `1` | **FAIL** | 4 Prettier formatting errors (`payments_controller.ts:80`, `payment_service.ts:128,132`, `zarinpal_gateway.spec.ts:75`) |
| Test (no env) | `cd backend && npm test` | `1` | **FAIL** | `EnvValidationException` (requires `DB_*`, `APP_KEY`, etc.) |
| Test (with test env) | `cd backend && NODE_ENV=test ... node ace test` | `0` | **PASS (partial)** | **28 passed, 18 skipped** (all DB-dependent functional suites skipped because PostgreSQL is not installed/running in sandbox) |

---

## 2. Backend & API Findings (Non-Security-Core & Contract/Logic Defects)
*(Security-specific vulnerabilities such as OTP race condition, Payment IDOR, XSS, and CORS are detailed in `05_SECURITY_AUDIT.md` as `SEC-01`..`SEC-14` and cross-referenced here.)*

### `BE-01` — `BookingService.validateInternal` Ignores `employee_services`, Exact Duration, & Booking Horizon
- **Category**: Business Logic / Booking Integrity
- **Severity**: **HIGH**
- **Affected Module**: Bookings (`POST /bookings`, `POST /bookings/validate`, `POST /bookings/:id/reschedule`)
- **Exact File & Line**: `backend/app/services/bookings/booking_service.ts:431-489`
- **Description**:
  1. When `input.employeeId` is provided, `validateInternal` checks that the employee belongs to `business.id` and is `active`, **but never queries `employee_services` to verify the employee actually performs `input.serviceId`**.
  2. Duration check `Math.abs(minutes - service.durationMinutes) > 5` permits ±5 minute discrepancies while `slotOk` checks only `s.start === startAt.toUTC().toISO()`, allowing a client to submit an altered `end` timestamp (e.g., 5 minutes shorter/longer than the real service duration).
  3. No `horizonDays` / `rescheduleHorizonDays` (14 days) bound is enforced server-side; a caller can book/reschedule arbitrarily far into the future.
- **Why it matters**: Clients can book an unqualified employee for a service or alter stored `end` bounds, corrupting overlap detection and schedule accuracy.
- **Expected behavior**: Reject if `employee_services` lacks `(employeeId, serviceId)`; require exact `endAt` matching the selected slot (`s.end === endAt.toUTC().toISO()`); enforce `horizonDays` policy.
- **Current behavior**: Accepts unlinked employee+service pairs, ±5 min altered `end` times, and unrestricted future dates.
- **Recommended fix**: Query `employee_services` in `validateInternal`, match both `s.start` and `s.end`, and reject dates outside `[today, today + horizonDays]` in `business.timezone`.
- **Verification method**: Functional test attempting `POST /bookings` with an employee not assigned to `serviceId`, altered `end` (+4 min), and `date = today + 30 days` — all must fail with `422` / `VALIDATION_ERROR`.

### `BE-02` — `BookingService.cancel()` Lacks Database Transaction & Row Lock
- **Category**: Concurrency / Financial & State Consistency
- **Severity**: **HIGH**
- **Affected Module**: Booking Cancellation (`POST /bookings/:id/cancel`)
- **Exact File & Line**: `backend/app/services/bookings/booking_service.ts:154-205`
- **Description**: `cancel()` loads `Booking` without `db.transaction` or `.forUpdate()`, checks `status` and cancel window in memory, then mutates and saves `booking` and creates `BookingEvent`.
- **Why it matters**: If a customer cancels simultaneously with `PaymentService.verify()` confirming payment or `jobs:process` expiring a hold, lost updates or invalid state transitions (`paid` + `cancelled` without `needs_refund`) can occur.
- **Expected behavior**: Execute `cancel()` inside `db.transaction` with `.forUpdate()` on the booking row (and check active payment state).
- **Current behavior**: Unsynchronized read-check-write outside a transaction.
- **Recommended fix**: Wrap `cancel()` in `db.transaction`, lock the `Booking` row with `.forUpdate()`, re-verify status/window, and emit `BookingEvent` inside the same transaction.
- **Verification method**: Concurrent `cancel` + `verify` functional test confirming serialized outcome without inconsistent state.

### `BE-03` — `BookingService.reschedule()` Bypasses Request Validation & Rejects/Crashes on Bad Dates
- **Category**: Input Validation / Booking Policy
- **Severity**: **MEDIUM**
- **Affected Module**: Booking Reschedule (`POST /bookings/:id/reschedule`)
- **Exact File & Line**: `backend/app/controllers/bookings_controller.ts:27-35`, `backend/app/services/bookings/booking_service.ts:207-295`
- **Description**: Unlike `store`/`validate`, `BookingsController.reschedule` reads `newStart` and `newEnd` raw without Vine validation and passes them directly to `reschedule()`. Inside `reschedule()`, `DateTime.fromISO(newStart)` is never checked for `.isValid` before checking `startAt < DateTime.now()` or querying slots. Additionally, `reschedule()` does not block rescheduling an unpaid online booking (`paymentStatus === 'pending'` with `holdExpiresAt`) or enforce `rescheduleHorizonDays` (14).
- **Why it matters**: Invalid ISO strings cause unexpected downstream errors or undefined slot lookups; unpaid bookings on a 15-minute hold can be rescheduled indefinitely without paying.
- **Expected behavior**: Validate `newStart`/`newEnd` via Vine (`isoTimestamp`), verify `.isValid`, block rescheduling when `paymentStatus === 'pending'` (awaiting online checkout), and enforce horizon bounds.
- **Current behavior**: Raw input + missing `isValid` guard + no unpaid-hold restriction.
- **Recommended fix**: Add Vine validator for `reschedule`, check `newStartAt.isValid && newEndAt.isValid`, and clarify/enforce hold rules on `reschedule`.
- **Verification method**: Send malformed `newStart: "bad"` (must return `422`, not `500`), and test rescheduling unpaid pending-payment booking.

### `BE-04` — `AvailabilityQueryService` Allows Past Hours on Today's Date & Lacks Date Format Validation
- **Category**: Availability Logic / Error Handling
- **Severity**: **MEDIUM**
- **Affected Module**: Availability Queries (`GET /businesses/:id/availability`, `/availability/range`, `/slots`)
- **Exact File & Line**: `backend/app/controllers/businesses_controller.ts:36-70`, `backend/app/services/availability/availability_query_service.ts:130-165`
- **Description**:
  1. `AvailabilityQueryService.dayContext` marks `date < todayKey` as `past`, **but does NOT filter out time slots whose `start` is earlier than the current clock time on `todayKey`**. Customers can view and book morning slots in the evening of the same day!
  2. `BusinessesController.availabilityRange` / `availability` passes `from`/`to`/`date` without `YYYY-MM-DD` validation; invalid `from`/`to` causes `eachDateKey` or Luxon formatting to fail or return `500 RangeError`.
- **Why it matters**: Allows booking elapsed same-day time slots and triggers `500` errors on malformed query parameters.
- **Expected behavior**: Validate `YYYY-MM-DD` query params (`422` on invalid format, cap range length e.g. `<= 31` days); for `date === todayKey`, exclude slots with `start <= now` in `business.timezone` (and return `past` / `fully-booked` if none remain).
- **Current behavior**: Same-day elapsed slots remain bookable; unvalidated date params risk `500`.
- **Recommended fix**: Add Vine validator for `date`/`from`/`to` (max 31 days) and filter slots with `slotStart <= nowInTimezone` when `date === todayKey`.
- **Verification method**: Request `/availability?date=<today>` at afternoon local time and verify morning slots are omitted; send `from=invalid` and expect `422`.

### `BE-05` — `EmployeeManagementService.view()` & `toBookableEmployeeDto` Omit `firstName`, `lastName`, `phone`, `userId`
- **Category**: API Contract Mismatch / Functional Blocker
- **Severity**: **CRITICAL** (Functional)
- **Affected Module**: Owner Employee Management (`GET/POST/PATCH /owner/businesses/:id/employees`)
- **Exact File & Line**: `backend/app/services/owner/employee_management_service.ts:313-328`, `backend/app/transformers/domain_transformers.ts:61-71`
- **Description**: `EmployeeManagementService.view()` spreads `toBookableEmployeeDto(employee, serviceIds)` which only includes `{ id, businessId, displayName, title?, avatarUrl, status, serviceIds }`. It omits `firstName`, `lastName`, `phone`, `userId`, `createdAt`, and `updatedAt` that frontend `ManagedEmployee` (`frontend/app/types/employee.ts:68-86`) and `useEmployeeForm.ts:166-175` strictly require.
- **Why it matters**: In `api` mode, opening `/owner/business/:id/employees/:employeeId/edit` passes `undefined` for `firstName` and `lastName` into `validateEmployeeForm()`, breaking employee editing completely.
- **Expected behavior**: `EmployeeManagementService.view()` (owner-authenticated only, NOT public `toBookableEmployeeDto`) must include `firstName`, `lastName`, `phone`, `userId`, `createdAt`, `updatedAt`.
- **Current behavior**: Fields omitted; edit employee page breaks in `api` mode.
- **Recommended fix**: Add `firstName: employee.firstName`, `lastName: employee.lastName`, `phone: employee.phone`, `userId: employee.userId ?? undefined`, `createdAt`, `updatedAt` in `EmployeeManagementService.view()` while keeping `toBookableEmployeeDto` stripped for public endpoints.
- **Verification method**: `GET /owner/businesses/:bizId/employees` and open edit page in Playwright `api` mode — form must pre-fill `firstName`, `lastName`, and `phone` and save cleanly.

### `BE-06` — `AvailabilityManagementService` Accepts Enabled Day With Empty Intervals & Mutates `id` on Update
- **Category**: Data Integrity / ORM Bug
- **Severity**: **MEDIUM**
- **Affected Module**: Owner Availability Management (`PUT /owner/businesses/:id/availability`)
- **Exact File & Line**: `backend/app/services/owner/availability_management_service.ts:45-100`
- **Description**:
  1. When `day.enabled === true` and `day.intervals` is `[]`, backend persists an enabled day with zero intervals (violating frontend `validateSchedule` rule).
  2. `BusinessAvailability.updateOrCreate({ businessId }, { id: newId(), ... })` and `EmployeeAvailabilityOverride.updateOrCreate` pass `id: newId()` in the update payload, attempting to overwrite the primary key `id` on existing rows!
- **Why it matters**: Overwriting PK `id` on existing schedule rows breaks foreign references/audits and risks DB errors; empty enabled days create confusing "open but 0 slots" states.
- **Expected behavior**: Reject `enabled: true` with `intervals.length === 0` (`422`), and only assign `id: newId()` when creating a new record (not updating).
- **Current behavior**: Persists invalid schedule; passes `id: newId()` to update payload.
- **Recommended fix**: Enforce `intervals.length >= 1` when `enabled === true`; replace `updateOrCreate` with explicit `findBy` + update or `create({ id: newId(), ... })`.
- **Verification method**: Call `PUT /owner/businesses/:id/availability` twice and assert `id` stays unchanged; send `enabled: true, intervals: []` and expect `422`.

### `BE-07` — `AppException` Drops `retryAfter` Header/Payload & `PaymentService.initiate` Returns Wrong Retry URL
- **Category**: API Error Handling & Payment Retry Contract
- **Severity**: **MEDIUM**
- **Affected Module**: Exception Handling & Payments
- **Exact File & Line**: `backend/app/exceptions/app_exception.ts:1-60`, `backend/app/services/payments/payment_service.ts:36-39, 362-366`
- **Description**:
  1. `AppException.rateLimited` accepts `retryAfter`, stores it on the instance, **but `handle()` never emits `Retry-After` HTTP header or `error.retryAfter` in JSON**.
  2. On an idempotent retry in `PaymentService.initiate`, `paymentUrlFor(existing)` returns `${callbackUrl}?Authority=${existing.authority}&Status=OK` (pointing directly to `/payments/zarinpal/callback`!) instead of the gateway StartPay / `fake-checkout` URL.
- **Why it matters**: Rate-limited clients cannot display cooldown timers; idempotent payment retries bypass checkout UI (and in real Zarinpal mode would hit callback without paying!).
- **Expected behavior**: Emit `Retry-After` header + JSON field on 429; reconstruct StartPay / `fake-checkout` URL in `paymentUrlFor(existing)`.
- **Current behavior**: `retryAfter` discarded; idempotent retry returns callback URL.
- **Recommended fix**: Add `retryAfter` in `AppException.handle()` and delegate `paymentUrlFor` to `getPaymentGateway().startPayUrl(existing.authority, existing.amountRial)`.
- **Verification method**: Trigger `429` and inspect headers/body; call `POST /payments/zarinpal/request` twice with same `idempotencyKey` and inspect `paymentUrl`.

### `BE-08` — Unvalidated Status Filter in `AdminService`, Unfiltered Memory `listMine()`, & Missing Owner Booking Endpoints
- **Category**: Validation / Scalability / Missing APIs
- **Severity**: **MEDIUM**
- **Affected Module**: Admin, Customer Bookings, Owner Bookings
- **Exact File & Line**:
  - `backend/app/services/admin/admin_service.ts:10-25` (`listBusinessesForReview` passes unvalidated `status` to SQL)
  - `backend/app/services/bookings/booking_service.ts:300-335` (`listMine` loads ALL user bookings into JS memory, filters `upcoming`/`past` in memory, with no pagination)
  - `backend/start/routes.ts` (zero owner booking endpoints: no list, confirm, reject, complete, no-show)
- **Description**:
  1. `AdminController.businesses` passes arbitrary `?status=` directly to `.where('status', status)` instead of validating against enum `['pending_review', 'active', 'suspended']`.
  2. `BookingService.listMine` loads all rows for `customer_id` into memory without SQL `WHERE`/`LIMIT`/`OFFSET`, which will degrade as booking history grows.
  3. Owners have **no API endpoints** to list their business's bookings or confirm/cancel/complete/no-show them (`manage.vue` is locked accordingly).
- **Recommended fix**: Validate admin `status` via Vine; push `upcoming`/`past` filtering and pagination into SQL in `listMine()`; design and implement `/owner/businesses/:id/bookings` + status transition endpoints with state-machine guards and row locks.
- **Verification method**: Call `/admin/businesses?status=bogus` (expect `422`); check SQL query plans on `/bookings/mine`.

### `BE-09` — Storage Adapter Operational Gaps (`MinioObjectStorage` & `FakeObjectStorage`)
- **Category**: Object Storage / Media Serving
- **Severity**: **MEDIUM**
- **Affected Module**: Avatar & Media Storage
- **Exact File & Line**: `backend/app/services/storage/minio_storage.ts:28-55`, `backend/app/services/storage/object_storage.ts:30-75`
- **Description**:
  1. `MinioObjectStorage.ensureBucket()` calls `makeBucket` without configuring a public-read bucket policy (while `upload()` returns direct `MINIO_PUBLIC_URL/bucket/key` URLs that will 403 unless the bucket allows public read or a signed/proxy URL is served).
  2. `ensureBucketPromise` caches the rejected Promise permanently if MinIO is momentarily unavailable at boot, wedging all subsequent uploads until server restart.
  3. `FakeObjectStorage` defaults `APP_URL` fallback to `http://127.0.0.1:3333` — unusable from Android emulators (`10.0.2.2`) or remote devices if `APP_URL` is unset.
- **Recommended fix**: Reset `this.ensureBucketPromise = null` inside `.catch()`, document/apply bucket read policy or serve media through a controlled public endpoint/CDN, and require `APP_URL` or derive from request host when in dev.
- **Verification method**: Simulate MinIO temporary outage, recover MinIO, and verify subsequent avatar upload succeeds and public image `GET` returns `200`.

### `BE-10` — `MainSeeder` Data Discrepancies & Unlinked Seeded Service/Employee
- **Category**: Seeding / Dev & QA Fidelity
- **Severity**: **LOW**
- **Affected Module**: Database Seeder
- **Exact File & Line**: `backend/database/seeders/main_seeder.ts`
- **Description**: `MainSeeder` creates a seeded business (`demo-barber`), service, and employee, **but never inserts a row into `employee_services`** linking them! As a result, when a customer picks the seeded service in `api` mode, `serviceEmployees` is empty (`requiresEmployee = false`) instead of letting them select the seeded employee. It also seeds external Unsplash image URLs (unreliable/blocked on offline or filtered environments).
- **Recommended fix**: Link the seeded employee and service in `employee_services`, and replace external Unsplash URLs with local seeded media or self-hosted placeholders.
- **Verification method**: Run `node ace db:seed`, query `/businesses/:id/employees`, and confirm `serviceIds` is non-empty.
