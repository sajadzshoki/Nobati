# 15 — User Activity Tracking, Admin Audit Logs & Campaign Readiness Audit

This audit evaluates Nobati against the mandatory V1 requirements for **comprehensive user activity tracking**, **tamper-evident administrative audit logs**, and **deterministic marketing/campaign segmentation readiness**.

---

## 1. Current Implementation Status Matrix

| Capability | Status | Evidence & Exact Files | Gaps |
|---|---|---|---|
| **User Registration & Login History** | **PARTIAL** (Indirect only) | `users.created_at`, `otp_challenges.created_at/ip` (`0001`, `0003`), `auth_access_tokens` (`0002`, deleted on logout!) | No dedicated login/logout/session event log (`auth_access_tokens` deletes rows on `logout()`, losing login history); no `last_login_at` on `users`. |
| **User Activity Event Stream (`user_activity_events`)** | **MISSING** | None | **Zero** event tracking for registration, login, logout, profile completion/changes, business/employee registration, category browsing, search queries, discovery views, booking lifecycle, payment funnel, or notification clicks. |
| **User Chronological Activity Timeline (Admin UI/API)** | **MISSING** | None | Admins cannot open a user profile and see chronological user activity, logins, bookings, or transactions. |
| **Domain Event Tables (`booking_events`, `payment_events`)** | **PARTIAL** | `backend/database/migrations/1730000000014_create_payment_events_table.ts`, `0016_create_booking_events_table.ts`, `0019_admin_invites_refunds.ts` (`payment_refund_actions`) | Good domain-level append logs for bookings & payments, **but** disconnected from a unified user activity timeline and never exposed to admins. |
| **Administrative Audit Logs (`admin_audit_events`)** | **PARTIAL** | `backend/app/models/admin_audit_event.ts`, `backend/app/services/admin/admin_service.ts:50-75, 134-184`, `AdminController.listAudit` | Records only 5 actions (`business.approve`, `business.reject`, `payment.refund_failed`, `payment.refunded`, `payment.refund_note`). Missing before/after state diffs for all other entities, IP/user-agent/requestId, DB immutability protection, pagination, and Admin UI. |
| **Deterministic User Segmentation ("First 100 Users", etc.)** | **MISSING** | `users` (`0001`) has `id` (ULID) + `created_at` | No `registration_seq` (auto-incrementing serial or deterministic `(created_at, id)` index/query), no admin segmentation endpoint, no cohort filter for "never booked", "completed first booking", "active/inactive", or date-window signups. |
| **Campaigns, Discounts & Promotional Packages** | **MISSING** | None | Zero DB schema, backend services, or admin/customer UI for campaigns, promo codes, discounts, packages, eligibility rules, or redemption tracking. |
| **Marketing Consent & Privacy Controls** | **MISSING** | None | No `marketing_opt_in` / consent timestamp on `users`, no unsubscribe/preference control in `/settings`, and no Privacy Policy disclosing analytics/campaign tracking (`AND-05`). |

---

## 2. User Activity Tracking Architecture Gaps & Requirements

### `ACT-01` — Missing `user_activity_events` Stream, Login History, & User Timeline (`HIGH`)
- **Affected Files**: `backend/app/services/auth/auth_service.ts`, `backend/database/migrations/`, `frontend/`
- **Current Behavior**: No `user_activity_events` table exists, `auth_access_tokens` deletes rows on logout (destroying login history), and zero funnel/interaction events are logged.
- **Required Fix**: Create `user_activity_events` + `users.last_login_at`, emit sanitized server-side domain events + allowlisted client discovery telemetry, and expose chronological user timeline in Admin UI.

### What Must Be Tracked (Without Collecting Sensitive Secrets)
1. **Auth & Account Events**: `user.registered`, `auth.otp_requested` (hashed/metadata only, NEVER OTP code), `auth.login_succeeded`, `auth.login_failed`, `auth.logout`, `user.profile_completed`, `user.profile_updated`, `user.avatar_updated`, `user.account_deleted`.
2. **Discovery & Engagement Events**: `discovery.home_viewed`, `category.browsed`, `search.executed` (query, categoryId, filters, resultCount), `business.viewed`, `favorite.added`, `favorite.removed`.
3. **Booking & Payment Funnel Events**: `booking.validated`, `booking.created`, `booking.confirmed`, `booking.rescheduled`, `booking.cancelled`, `booking.completed`, `booking.no_show`, `payment.initiated`, `payment.succeeded`, `payment.failed`, `payment.needs_refund`, `payment.refunded`.
4. **Commercial & Notification Events** (when modules launch): `package.purchased`, `discount.applied`, `campaign.enrolled`, `notification.opened`.
5. **Business / Employee Lifecycle Events**: `business.registered`, `business.approved`, `business.suspended`, `employee.invited`, `employee.accepted`, `employee.created`, `service.created`.

### Privacy & Security Constraints (`ACT-SEC`)
- **Strict Prohibitions**: **NEVER** log OTP codes, `code_hash`, Bearer `accessToken`, `auth_access_tokens` secrets, passwords, full Zarinpal `Authority`/card PANs, or unmasked third-party secrets in `user_activity_events` or `admin_audit_events`.
- **Schema Design (`user_activity_events`)**:
  - `id` (ULID PK), `user_id` (nullable FK -> `users.id` indexed), `session_id` (opaque hash/correlation id), `event_type` (indexed string), `entity_type` (nullable string), `entity_id` (nullable string), `metadata` (`jsonb` sanitized allowlist), `platform` (`web` | `android` | `ios` | `api`), `app_version`, `ip_hash` or truncated/ops IP per privacy policy, `created_at` (indexed `(user_id, created_at DESC)` and `(event_type, created_at DESC)`).
- **Capture Reliability**: Emit events server-side inside domain services (auth, bookings, payments, favorites, profile, owner, admin) plus an authenticated lightweight telemetry endpoint (`POST /analytics/events` with strict event-type allowlist & rate limit) for client-only discovery events (category click, screen view if desired), preferring server-side `GET /businesses/:id` & `GET /businesses` capture where possible so AdBlockers/network loss don't skew core funnels.

---

## 3. Administrative Audit Log Gaps & Hardening

### `ACT-02` — Partial `admin_audit_events` Lacking Full Coverage, Before/After Diffs, & Immutability (`HIGH`)
- **Affected Files**: `backend/database/migrations/1730000000019_admin_invites_refunds.ts`, `backend/app/models/admin_audit_event.ts`, `backend/app/services/admin/admin_service.ts`

Current `admin_audit_events` (`backend/database/migrations/1730000000019_admin_invites_refunds.ts:11-26`):
- **Good**: Uses `onDelete('RESTRICT')` on `actor_user_id` so deleting an actor user cannot silently erase audit history.
- **Gaps**:
  1. **Coverage**: Only 2 flows (`reviewBusiness`, `attemptRefund`/`addRefundNote`) write to `admin_audit_events`. Every admin mutation (user edit/suspend/delete, business edit/delete, employee edit/reassign, category/profession CRUD, booking cancel/reschedule, campaign/discount/package creation, platform config change) MUST emit an audit event inside the same database transaction.
  2. **Schema**: Add `before_state` (`jsonb`), `after_state` (`jsonb`), `actor_ip`, `user_agent`, `request_id` (with automatic field redaction stripping sensitive keys).
  3. **Immutability**: Add PostgreSQL `BEFORE UPDATE OR DELETE` trigger (or restricted DB role) on `admin_audit_events` throwing an exception on modification/deletion attempts, and expose zero `PUT/PATCH/DELETE` routes for audit logs.
  4. **Querying**: Add paginated `GET /admin/audit` filtering by `actorUserId`, `action`, `targetType`, `targetId`, `from`, `to`.

---

## 4. Marketing, Segmentation & Campaign Readiness Design

### `ACT-03` — Missing Deterministic `registration_seq`, Segmentation Queries, & Campaign/Discount/Package Schema (`MEDIUM`)
- **Affected Files**: `backend/database/migrations/1730000000001_create_users_table.ts`, `backend/app/models/user.ts`

### Deterministic "First N Users" & Cohort Eligibility
- **Why Current Schema Needs Hardening**: `users.created_at` alone can tie at millisecond precision under concurrent signups, and `users.id` (ULID) is random within the same millisecond.
- **Recommended Solution**:
  - Add `registration_seq` (`BIGSERIAL UNIQUE NOT NULL`) on `users` (Postgres sequence generated atomically on insert). This guarantees a **100% deterministic, monotonic, auditable ordering** (`registration_seq <= 100` identifies the exact first 100 registered users with zero race conditions or frontend counter drift).
  - Add `marketing_opt_in` (`boolean default false`), `marketing_consent_at` (`timestamp`), `first_booking_at` (`timestamp`), `last_active_at` (`timestamp`) or indexed materialized/SQL queries over `bookings` & `user_activity_events`.
  - **Supported Segmentation Filters** (server-side SQL):
    - Registration rank (`registration_seq BETWEEN a AND b`, e.g., `1..100`)
    - Registration date window (`created_at BETWEEN from AND to`)
    - Booking count / status (`0` bookings, `>= 1` completed booking, first booking in date range)
    - Activity window (`last_active_at >= X` / inactive since `Y`)
    - Package ownership / discount redemption history
    - Explicit marketing consent (`marketing_opt_in = true`)

### Future-Ready Campaign, Discount & Package Schema
1. **`packages` & `user_packages`**: Define reusable credit/service packages (name, price/free-grant flag, valid duration, included services/credits, active status) and per-user balances (`source`: `purchased` | `campaign_grant` | `admin_grant`, `campaign_id`, `expires_at`, `remaining_uses`).
2. **`discounts` (Promo Codes)**: `code` (unique uppercase), `type` (`percent` | `fixed_toman`), `value`, `max_discount_toman`, `min_order_toman`, `usage_limit_total`, `usage_limit_per_user`, `starts_at`, `ends_at`, `is_active`, `scope` (global/category/business/service).
3. **`campaigns` & `campaign_executions`**: `id`, `name`, `description`, `rule_spec` (`jsonb` — deterministic eligibility criteria), `reward_type` (`package` | `discount` | `notification_only`), `reward_ref_id`, `status` (`draft` | `scheduled` | `active` | `paused` | `completed`), `requires_admin_approval` (`true`), `approved_by_user_id`, `approved_at`.
4. **Governance**: Campaigns remain strictly in `draft` until an authorized administrator previews the exact matched segment count (`DRY RUN`), explicitly approves, and triggers execution—recording every granted reward or message dispatch against `campaign_executions` + `admin_audit_events`.

---

## 5. Activity, Audit & Campaign Verification Matrix (Mandatory V1)

| Requirement | Status | Affected Files | Required APIs & DB Changes | Priority | Acceptance Criteria & Required Tests |
|---|---|---|---|---|---|
| **User Activity Tracking & Timeline (`ACT-01`)** | **MISSING** | `backend/app/services/{auth,bookings,payments,favorites,users}/*`, new `analytics_controller.ts`, `frontend/app/pages/admin/users/[id].vue` | **DB**: `user_activity_events`, `users.last_login_at`. **APIs**: `GET /admin/users/:id/activity`, `POST /analytics/events` (allowlisted, rate-limited) | `P0` | Login, logout, search, view, booking, payment, & favorite emit sanitized events with zero OTP/token leaks; Admin UI renders chronological timeline. **Tests**: Functional flow test asserting ordered events & zero secret substrings. |
| **Hardened Immutable Admin Audit Logs (`ACT-02`)** | **PARTIAL** | `admin_audit_event.ts`, `admin_service.ts`, all `admin_*_controller.ts`, `frontend/app/pages/admin/audit.vue` | **DB**: add `before_state`, `after_state`, `actor_ip`, `user_agent`, `request_id` + `BEFORE UPDATE OR DELETE` trigger on `admin_audit_events`. **API**: paginated `GET /admin/audit` | `P0` | Every admin write records redacted before/after diffs transactionally; `UPDATE`/`DELETE` fails at DB layer. **Tests**: DB immutability test + functional audit-diff test. |
| **Deterministic "First 100 Users" & Segmentation (`ACT-03`)** | **MISSING** | `users` model/migration, new `admin_campaigns_controller.ts`, `frontend/app/pages/admin/{campaigns,discounts,packages}.vue` | **DB**: `users.registration_seq BIGSERIAL UNIQUE`, `marketing_opt_in`, `marketing_consent_at`, `packages`, `user_packages`, `discounts`, `campaigns`, `campaign_executions`. **APIs**: `/admin/segments/preview`, `/admin/campaigns/*`, `/admin/packages/*`, `/admin/discounts/*` | `P0` (`registration_seq`) / `P1` (Campaign/Discount/Package UI & APIs) | Concurrent signups receive unique monotonic `registration_seq`; `registration_seq <= 100` returns exact first 100 users; dry-run & idempotent campaign execution verified. **Tests**: Concurrency signup sequence test + segmentation & promo code functional tests. |
