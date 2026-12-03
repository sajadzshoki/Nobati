# 04 — Database Audit (`backend/database/`)

This audit examines the PostgreSQL schema across all 20 migrations (`backend/database/migrations/1730000000001..0020`), Lucid models (`backend/app/models/*.ts`), seeders, indexing, concurrency constraints, and query patterns.
**Important Environment Note**: PostgreSQL is not installed in this sandbox; therefore live migration execution, `EXPLAIN ANALYZE`, and live constraint testing are **UNVERIFIED** at runtime and verified purely by static inspection of all 20 migrations and models.

## 1. Schema Inventory (20 Migrations)

1. `users` (`0001`): `id` (string PK), `phone` (unique), `first_name`, `last_name`, `avatar_url`, `avatar_storage_key` (added in `0018`), timestamps.
2. `auth_access_tokens` (`0002`): AdonisJS access tokens (`tokenable_id` FK -> `users.id` cascade).
3. `otp_challenges` (`0003`): `request_id` (unique), `phone`, `code_hash`, `expires_at`, `consumed_at`, `attempts`, `max_attempts`, `ip`.
4. `categories` (`0004`): `slug` (unique), `name`, `icon`, `sort_order`.
5. `businesses` (`0005`): `owner_user_id` FK -> `users`, `category_id` FK -> `categories`, `slug` (unique), `status`, `rating_average`, `rating_count`, `lat`/`lng`, `concurrent_capacity`, `cancel_min_minutes`, `payment_mode`, `timezone`, `deleted_at`.
6. `services` (`0006`): `business_id` FK -> `businesses`, `duration_minutes`, `price_toman`, `status`, `deleted_at`.
7. `employees` (`0007`): `business_id` FK -> `businesses`, `user_id` nullable FK -> `users`, `status`, `deleted_at`.
8. `employee_services` (`0008`): composite PK `(employee_id, service_id)` FKs cascade.
9. `business_availabilities` (`0009`): `business_id` unique FK -> `businesses`, `days` (`jsonb`).
10. `employee_availability_overrides` (`0010`): `employee_id` unique FK -> `employees`, `days` (`jsonb`).
11. `bookings` (`0011`): `business_id`, `customer_id`, `service_id`, `employee_id` (nullable), `start_at`, `end_at`, `price_toman`, `status`, `payment_status`, `hold_expires_at`, `service_snapshot` (`jsonb`), `employee_snapshot` (`jsonb`), `deleted_at`.
12. `booking_events` (`0012`): `booking_id`, `actor_user_id`, `event_type`, `payload` (`jsonb`).
13. `payments` (`0013`, `0019`): `booking_id`, `user_id`, `amount_toman`, `amount_rial`, `authority` (unique), `ref_id`, `status`, `idempotency_key` (unique), `metadata` (`jsonb`).
14. `payment_events` (`0014`): `payment_id`, `event_type`, `idempotency_key` (unique), `payload` (`jsonb`).
15. `favorites` (`0015`): composite PK `(user_id, business_id)`.
16. `business_members` (`0016`) & `employee_invites` (`0017`): member roles & invite tokens.
17. `0020_add_pending_hold_and_indexes.ts`: adds index `(status, hold_expires_at)` on `bookings` and `(payment_status)` on `bookings` (name implies hold/indexes; let's note exact indexes).

---

## 2. Database Findings

### `DB-01` — Global `idempotency_key` Unique Constraint on `payments` Without `(user_id, idempotency_key)` Scoping
- **Category**: Schema & Constraint Design
- **Severity**: **HIGH** (Cross-referenced with `SEC-02`)
- **Affected Table**: `payments`
- **Exact File & Line**: `backend/database/migrations/1730000000013_create_payments_table.ts`
- **Description**: `idempotency_key` is globally `UNIQUE` across all users, rather than composite `UNIQUE (user_id, idempotency_key)`, AND there is **no partial unique index enforcing at most one active/in-flight payment (`status IN ('initiated', 'redirecting')`) per `booking_id`**.
- **Why it matters**: (1) Combined with `PaymentService.initiate` missing a `userId` check, two users supplying the same key collide or leak data (`SEC-02`); (2) two concurrent `initiate` requests with different keys for the same `booking_id` can create two parallel active Zarinpal authorities for one booking.
- **Expected behavior**: Composite unique `(user_id, idempotency_key)` plus a partial unique index `CREATE UNIQUE INDEX payments_one_active_per_booking ON payments (booking_id) WHERE status IN ('initiated', 'redirecting')` (and `WHERE status = 'paid'`).
- **Current behavior**: Global `idempotency_key` uniqueness and unbounded concurrent payment rows per `booking_id`.
- **Recommended fix**: Migration altering `payments` unique index to `(user_id, idempotency_key)` and adding partial unique indexes for active and paid payments per `booking_id`, paired with `Booking` row lock during `initiate`.
- **Verification method**: Run concurrent `initiate` calls with different keys for the same booking and confirm only one succeeds.

### `DB-02` — Orphaned / Disconnected `business_members` Table vs `OwnerAccess` & `AuthService`
- **Category**: Schema Coherence / Data Model Drift
- **Severity**: **HIGH**
- **Affected Tables**: `business_members`, `businesses`, `employees`
- **Exact File & Line**: `backend/database/migrations/1730000000016_create_business_members_table.ts`, `backend/app/services/owner/owner_access.ts`, `backend/app/services/auth/auth_service.ts:127-149`, `backend/app/services/owner/employee_management_service.ts:276-288`
- **Description**: `EmployeeInviteService` and `MainSeeder` insert rows into `business_members` (intended to unify `owner`/`staff` membership), **but neither `AuthService.capabilitiesFor()` nor `OwnerAccess.assertOwnsBusiness()` reads `business_members`**! Furthermore, `EmployeeManagementService.unlinkAccount()` clears `employees.user_id` without deleting or deactivating the corresponding `business_members` row, leaving stale membership rows behind.
- **Why it matters**: Accepted invites or staff memberships do not grant consistent capabilities/permissions, and unlinking an employee leaves orphan records in `business_members`.
- **Expected behavior**: Establish a single source of truth—either integrate `business_members` consistently into `capabilitiesFor`, `OwnerAccess`, and `unlinkAccount`, or remove unused `business_members` writes until RBAC is designed.
- **Current behavior**: `business_members` is write-only in invites/seeder and ignored by authorization & capability resolution.
- **Recommended fix**: Update `unlinkAccount` to clean up `business_members`, and decide (with owner) whether `business_members` drives `capabilitiesFor` or is deferred.
- **Verification method**: Accept an invite, unlink employee, verify `business_members` and `/auth/me` capabilities stay synchronized.

### `DB-03` — Missing PostgreSQL Exclusion / Concurrency Guard Against Double-Booking Under `READ COMMITTED`
- **Category**: Concurrency / Slot Integrity
- **Severity**: **MEDIUM** (Confirmed architectural risk)
- **Affected Table**: `bookings`
- **Exact File & Line**: `backend/database/migrations/1730000000011_create_bookings_table.ts`, `backend/app/services/bookings/booking_service.ts:95-145`
- **Description**: `BookingService.create` checks slot availability (`validateInternal`), then locks either the `employee` row (`employeeId !== null`) OR the `business` row (`employeeId === null`) via `.forUpdate()` inside a transaction and re-queries overlapping bookings.
  - **Gap 1**: When `business.concurrentCapacity > 1` or when an employee-specific booking is created alongside a `null`-employee ("any specialist") booking, locking only `employee` does **not** serialize against a concurrent `employeeId = null` booking that locks `business`, and vice versa!
  - **Gap 2**: `AvailabilityEngine` ignores `concurrentCapacity` vs employee-less bookings carefully, and there is no DB exclusion constraint for `capacity = 1` employee slots.
- **Why it matters**: Two simultaneous requests (one specifying `employeeId`, one specifying `employeeId: null`) lock different rows (`employees` vs `businesses`) and can double-book the business's capacity.
- **Expected behavior**: Serialize all booking writes for a `businessId` by locking the `businesses` row (`forUpdate()`) consistently (or locking `businesses` first, then `employees`) for both `create` and `reschedule`.
- **Current behavior**: Mixed lock targets (`employees` when `employeeId` set, `businesses` when null).
- **Recommended fix**: Always acquire `SELECT ... FOR UPDATE` on the `businesses` row first (at minimum) inside `create` and `reschedule` transactions before running overlap checks.
- **Verification method**: Fire two parallel `POST /bookings` calls for the same slot (one with `employeeId`, one with `employeeId: null` when capacity=1) and verify only one succeeds.

### `DB-04` — Severe N+1 Query Patterns in Availability Range, Owner Summary, Services & Employees
- **Category**: Query Performance / Scalability
- **Severity**: **MEDIUM**
- **Affected Tables**: `businesses`, `business_availabilities`, `services`, `employees`, `employee_availability_overrides`, `bookings`, `employee_services`
- **Exact File & Line**:
  - `backend/app/services/availability/availability_query_service.ts:44-63` (`getDateAvailability` calls `getDayAvailability` in a `for` loop over 14 dates — ~10 queries × 14 days = **~140–150 SQL queries per HTTP request**)
  - `backend/app/services/owner/owner_service.ts:45-100` (`summaryOf` loops businesses)
  - `backend/app/services/owner/service_management_service.ts` (`list` -> `view` per service)
  - `backend/app/services/owner/employee_management_service.ts` (`list` -> `view` per employee)
- **Why it matters**: Every customer entering Step 3 of booking (`GET /businesses/:id/availability/range`) triggers ~140+ sequential PostgreSQL queries, causing severe latency under modest concurrency.
- **Expected behavior**: `getDateAvailability` should fetch the business, schedule, service, employee, override, and all bookings across `[from, to]` in **<= 6 queries total**, then compute all 14 days in memory. Likewise batch counts/relations in `OwnerService`, `ServiceManagementService`, and `EmployeeManagementService`.
- **Current behavior**: Sequential per-day and per-entity database roundtrips.
- **Recommended fix**: Refactor `getDateAvailability` to load schedule + date-range bookings once and iterate purely in memory; batch `GROUP BY` counts in owner services.
- **Verification method**: Enable Lucid/Knex query logging (`DB_DEBUG=true`) on `GET /availability/range` and assert `<= 6` SQL queries.

### `DB-05` — Missing Composite Indexes & Unenforced Check Constraints
- **Category**: Indexing & Data Integrity
- **Severity**: **LOW**
- **Affected Tables**: `bookings`, `otp_challenges`, `businesses`
- **Exact File & Line**: `backend/database/migrations/1730000000011_create_bookings_table.ts`, `0003_create_otp_challenges_table.ts`, `0005_create_businesses_table.ts`
- **Description**:
  1. `bookings` overlap queries filter `(business_id, deleted_at, status, start_at, end_at)` and customer list filters `(customer_id, deleted_at, start_at)`. A composite index `(business_id, start_at, end_at) WHERE deleted_at IS NULL` and `(customer_id, start_at)` will keep queries fast as rows grow.
  2. `otp_challenges` queries `(phone, created_at)` and `(ip, created_at)` for rate-limiting on every OTP request — verify/ensure composite indexes exist on `(phone, created_at)` and `(ip, created_at)` and periodic cleanup of expired challenges.
  3. `businesses.concurrent_capacity` (`>= 1`), `services.price_toman` (`>= 0`), and `services.duration_minutes` (`>= 5`) lack DB `CHECK` constraints.
  4. `users` has no soft-delete or anonymized deletion cascade strategy (needed once account deletion is added).
- **Recommended fix**: Add a migration with composite indexes on `bookings` and `otp_challenges`, plus `CHECK` constraints on positive durations/prices/capacity and `start_at < end_at`.
- **Verification method**: Run migration against PostgreSQL and inspect `\d bookings` and `EXPLAIN ANALYZE` on overlap/list queries.

### `DB-06` — `jobs:process` Hold Expiry Command Lacks `FOR UPDATE SKIP LOCKED` & Automated Scheduling
- **Category**: Background Jobs / DB Locking
- **Severity**: **MEDIUM**
- **Affected Tables**: `bookings`, `payments`
- **Exact File & Line**: `backend/commands/process_jobs.ts:1-60`
- **Description**: `node ace jobs:process` queries expired pending bookings without `.forUpdate().skipLocked()` and runs only when manually invoked via CLI (no interval/cron runner in app or container). Also, look at `payment_service.ts` vs `process_jobs.ts`: if `jobs:process` cancels an expired booking while `verify()` is concurrently capturing Zarinpal payment, row locking order (`payments` then `bookings` vs `bookings` then `payments`) must stay deadlock-free.
- **Recommended fix**: Use `FOR UPDATE SKIP LOCKED` inside `db.transaction` per expired booking (consistent lock order: `bookings` -> `payments`), and deploy a scheduled cron/worker process every 60 seconds.
- **Verification method**: Run two concurrent `jobs:process` invocations and confirm zero duplicate `hold_expired` events or deadlocks.
