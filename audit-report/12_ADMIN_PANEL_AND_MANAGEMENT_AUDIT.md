# 12 — Admin Panel & Centralized Management Audit

This audit evaluates Nobati against the mandatory V1 requirement for a **complete, centralized, production-ready Administration Panel** requiring zero direct database access or developer intervention for routine operations.

---

## 1. Executive Assessment of Existing Admin Implementation

| Layer | Status | Evidence |
|---|---|---|
| **Database (`is_system_admin`, `admin_audit_events`, `payment_refund_actions`)** | **PARTIAL** | Migration `1730000000019_admin_invites_refunds.ts` adds `users.is_system_admin`, `admin_audit_events`, and `payment_refund_actions`. Missing tables for professions, packages, discounts/campaigns, support tickets, feedback, banners, platform settings, and user activity logs. |
| **Backend Auth & RBAC (`SystemAdminMiddleware`, `system_admin.ts`)** | **PARTIAL** | `backend/app/middleware/system_admin_middleware.ts` & `backend/app/services/admin/system_admin.ts` enforce `isSystemAdmin` or `SYSTEM_ADMIN_PHONES`. **Gap**: `AuthService.serializeUser()` (`backend/app/services/auth/auth_service.ts:116-125`) does **not** return `isSystemAdmin` or an `admin` capability, so frontend cannot detect admin privileges! Also no granular sub-admin/support/finance roles exist. |
| **Backend Admin Endpoints (`AdminController`, `AdminService`)** | **PARTIAL** (Minimal Ops Only) | Only 7 routes exist in `backend/start/routes.ts:161-171`: list businesses by status (no pagination, hardcoded `limit(100)`), approve/reject business, list `needs_refund` payments (`limit(100)`), show payment, attempt refund, add refund note, list audit events (`limit(100)`). |
| **Frontend Admin Panel** | **MISSING** | **0** pages, **0** layouts/navigation items, **0** service adapters, **0** TypeScript types for Admin exist anywhere in `frontend/`. |

---

## 2. Admin Module Inventory & CRUD / Pagination Coverage

| # | Module / Entity | Status | List | Detail | Create | Edit | Delete / Soft-Delete | Search / Filter / Sort | Server-Side Pagination | Key Code Evidence / Missing Pieces |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **Users** | **MISSING** | No | No | N/A | No | No | No | No | `users` table (`0001`, `0019`) lacks `status` (active/inactive/suspended), `email`, `deleted_at`, `last_login_at`. No `/admin/users` endpoints or UI. No timeline, login history, or user bookings/payments view. |
| 2 | **Businesses** | **PARTIAL** | Backend (`limit 100`) | No (uses public DTO) | No | No | No | `status` only (unvalidated `BE-08`) | No | `AdminService.listBusinessesForReview` + `reviewBusiness` (`approve`/`reject`) exist in backend only. Missing: search, multi-filter, edit, activate/deactivate, delete, view employees/services/schedules/bookings/stats/activity. |
| 3 | **Employees** | **MISSING** | No (owner-scoped only) | No | No | No | No | No | No | No admin-wide `/admin/employees` endpoints or UI to view across businesses, edit, activate/deactivate, assign/reassign businesses, view schedules/services/bookings. |
| 4 | **Categories** | **MISSING** | Public `/categories` only | No | No | No | No | No | No | `business_categories` (`0004`) has only `id, slug, name, icon, sort_order`. Missing `parent_id` (hierarchy), `is_active`, `image_url`, `deleted_at`, and `/admin/categories` CRUD + safe deletion checks. |
| 5 | **Professions / Job Types** | **MISSING** | No | No | No | No | No | No | No | No `professions` or `category_professions` tables, models, endpoints, or UI exist anywhere in the codebase. |
| 6 | **Bookings** | **MISSING** | No (customer-only `/bookings/mine`) | No | No | No | No | No | No | No `/admin/bookings` endpoints or UI to list, search, filter (business/employee/customer/date/status), inspect transitions (`booking_events`), detect overlaps/duplicates, or cancel/modify with audit logging. |
| 7 | **Services** | **MISSING** | No (owner/public scoped) | No | No | No | No | No | No | No `/admin/services` cross-platform moderation/CRUD/search/pagination. |
| 8 | **Payments & Refunds** | **PARTIAL** | `needs_refund` only (`limit 100`) | `GET /admin/payments/:id` | N/A | Refund/Note only | N/A | No | No | `AdminController` only lists `needs_refund`; admins cannot search all payments (paid/failed/expired/redirecting), filter by date/business/user, or paginate. |
| 9 | **Packages / Subscriptions** | **MISSING** | No | No | No | No | No | No | No | Not present in DB, backend, or frontend (`15_USER_ACTIVITY_AND_CAMPAIGN_AUDIT.md`). |
| 10 | **Discounts & Promotions / Campaigns** | **MISSING** | No | No | No | No | No | No | No | Not present in DB, backend, or frontend. |
| 11 | **Notifications (Broadcast / Templates)** | **MISSING** | No | No | No | No | No | No | No | `UnavailableNotificationService` stub only; no backend tables or admin broadcast/log UI. |
| 12 | **Reports / Analytics Dashboard** | **MISSING** | No | No | N/A | N/A | N/A | No | N/A | No platform KPIs, revenue, booking funnel, or exportable reports. |
| 13 | **Support Requests / User Feedback** | **MISSING** | No | No | No | No | No | No | No | No ticketing, dispute, or feedback entities exist. |
| 14 | **Reviews / Moderation** | **MISSING** | No | No | No | No | No | No | No | `businesses.rating_average` & `rating_count` exist (`0005`), but no `reviews` table or moderation UI exists. |
| 15 | **Platform Config & Content/Banners** | **MISSING** | No | No | No | No | No | No | No | Policies (`pendingHoldMinutes`, `defaultCancelMinutes`, featured slots) are hardcoded in `config/booking.ts` & DB seed; no dynamic platform config or home banner management. |
| 16 | **Admin Audit Logs** | **PARTIAL** | Backend (`limit 100`) | No | Append-only | Forbidden | Forbidden | `targetType`, `targetId` only | No | `admin_audit_events` exists, but lacks pagination, date/actor/action filtering, before/after structured diffs across all admin actions, immutability triggers/permissions, and frontend viewer. |

---

## 3. Role, Permission & Security Gaps in Admin Scope

1. **`ADMIN-01` (CRITICAL)**: `AuthService.serializeUser()` (`backend/app/services/auth/auth_service.ts:116-149`) omits `isSystemAdmin` / `'admin'` capability. Frontend `UserCapability` (`frontend/app/types/user.ts`) only models `'customer' | 'owner' | 'employee'`.
2. **`ADMIN-02` (HIGH)**: Binary admin model (`isSystemAdmin: boolean`) lacks role granularity (e.g., Super Admin, Support Agent, Finance/Refund Ops, Content Moderator) needed before team operations scale.
3. **`ADMIN-03` (HIGH)**: `AdminService.listBusinessesForReview()` (`backend/app/services/admin/admin_service.ts:16-25`) exposes `toBusinessDto` (`ownerUserId`), lacks Vine query validation (`BE-08`), and caps results at `.limit(100)` with no pagination metadata (`total`, `page`, `perPage`).
4. **`ADMIN-04` (HIGH)**: Sensitive data protection rule—future `/admin/users/*` and `/admin/bookings/*` endpoints must explicitly exclude `otp_challenges.code_hash`, `auth_access_tokens.hash`, raw payment gateway credentials, and full Zarinpal merchant secrets from responses and audit logs.
5. **`ADMIN-05` (MEDIUM)**: No safeguards against self-deletion/self-suspension (an admin accidentally deactivating or deleting their own admin account) or deleting categories/professions/businesses that still have active bookings.

---

## 4. Required Database Additions for Admin Panel

| Table / Change | Purpose | Key Columns / Constraints |
|---|---|---|
| `users` (`ALTER`) | Account lifecycle & search | `email` (nullable unique), `status` (`active` \| `inactive` \| `suspended`), `status_reason`, `suspended_at`, `last_login_at`, `deleted_at` |
| `business_categories` (`ALTER`) | Hierarchy, toggling & safe delete | `parent_id` (nullable self-FK), `is_active` (bool), `image_url`, `deleted_at` |
| `professions` & `category_professions` (`CREATE`) | Job / profession management | `id`, `slug` (unique), `name`, `description`, `is_active`, `sort_order`, `deleted_at`; M2M `category_id`, `profession_id` |
| `business_professions` (`CREATE`, optional) | Link businesses to professions | `business_id`, `profession_id` |
| `user_activity_events` (`CREATE`) | Chronological user activity & login history | See Report `15` |
| `admin_audit_events` (`ALTER`) | Full accountability | Add `actor_ip`, `user_agent`, `before_state` (`jsonb`), `after_state` (`jsonb`), `request_id`; DB policy denying `UPDATE`/`DELETE` |
| `packages`, `user_packages`, `discounts`, `campaigns`, `campaign_redemptions` (`CREATE`) | Commercial & marketing entities | See Report `15` |
| `support_tickets`, `ticket_messages`, `reviews`, `banners`, `platform_settings` (`CREATE`) | Operations, moderation, content & config | Key-value `platform_settings` with schema validation; `banners` with `sort_order`, `is_active`, `target_url`, `starts_at`, `ends_at` |

---

## 5. Required Backend APIs & Frontend Pages

### Required Backend Endpoints (All Paginated via Standard `{ items, meta: { total, page, perPage, lastPage } }`)
- **Users**: `GET /admin/users` (search/filter/sort/paginate), `GET /admin/users/:id`, `PATCH /admin/users/:id`, `POST /admin/users/:id/status` (activate/deactivate/suspend/restore), `DELETE /admin/users/:id` (soft-delete + token revocation), `GET /admin/users/:id/activity`, `GET /admin/users/:id/bookings`, `GET /admin/users/:id/payments`.
- **Businesses**: `GET /admin/businesses` (paginated, search, category/status/verified/city filters), `POST /admin/businesses`, `GET /admin/businesses/:id`, `PATCH /admin/businesses/:id`, `POST /admin/businesses/:id/status`, `DELETE /admin/businesses/:id`, `GET /admin/businesses/:id/employees|services|schedules|bookings|activity`.
- **Employees**: `GET /admin/employees` (paginated, search, business/status filters), `GET /admin/employees/:id`, `POST /admin/employees`, `PATCH /admin/employees/:id`, `POST /admin/employees/:id/status`, `PUT /admin/employees/:id/services`, `GET /admin/employees/:id/bookings`.
- **Categories & Professions**: Full CRUD + reorder + toggle status + soft-delete on `/admin/categories` and `/admin/professions`.
- **Bookings**: `GET /admin/bookings` (paginated, multi-filter, conflict flag), `GET /admin/bookings/:id` (with `booking_events` + payment), `POST /admin/bookings/:id/cancel`, `POST /admin/bookings/:id/reschedule`.
- **Payments, Services, Campaigns/Discounts/Packages, Support, Reviews, Settings, Banners, Audit**: Full paginated CRUD/ops endpoints under `/admin/*`, every mutation writing `AdminAuditEvent` inside the same `db.transaction`.

### Required Frontend Admin Pages (`/admin/*` — Separate Desktop-Friendly + Responsive Admin Layout)
- Middleware guard (`access: 'auth', capability: 'admin'`) + dedicated `layouts/admin.vue` (sidebar/drawer navigation, global search, standard paginated table/filter/sort component with URL-persisted query state).
- Pages:
  - `/admin` (KPI overview, pending business reviews, `needs_refund` alerts, booking trends)
  - `/admin/users` & `/admin/users/[id]` (profile, edit, status controls, chronological activity timeline, bookings/payments/packages tabs)
  - `/admin/businesses` & `/admin/businesses/[id]` (directory, create/edit, approval/suspension, sub-tabs for employees, services, hours, bookings, stats)
  - `/admin/employees` & `/admin/employees/[id]` (cross-business directory, edit, business assignment, schedule, services, bookings)
  - `/admin/categories` & `/admin/professions` (tree/ordered list, create/edit modal, safe delete guard, business counts)
  - `/admin/bookings` & `/admin/bookings/[id]` (filterable table, conflict detector badge, history timeline, admin cancel/reschedule)
  - `/admin/payments` & `/admin/payments/[id]` (all payments + `needs_refund` queue + refund actions/notes)
  - `/admin/campaigns`, `/admin/discounts`, `/admin/packages`
  - `/admin/reviews`, `/admin/support`, `/admin/banners`, `/admin/settings`, `/admin/audit`

## 6. Requirement Verification & Testing Matrix (Mandatory V1)

| Requirement | Status | Exact Missing Functionality | Priority | Acceptance Criteria | Required Tests |
|---|---|---|---|---|---|
| **Admin Capability & RBAC (`ADMIN-01`, `ADMIN-02`)** | **PARTIAL** | `AuthService.serializeUser` omits admin flag/capability; no granular sub-admin roles | `P0` | `/auth/me` returns `{ kind: 'admin', role }`; non-admin receives `403` on `/admin/*`; granular role permissions enforced | Functional RBAC tests (`super_admin`, `ops_support`, `finance_ops`, `moderator`, non-admin `403`) |
| **Users Admin CRUD & Lifecycle (`ADMIN-04`, `ADMIN-05`)** | **MISSING** | List/search/filter/sort/paginate users; edit; activate/deactivate/suspend/restore; soft-delete; user timeline/bookings/payments; self-suspension guard | `P0` | All user lifecycle transitions persist, revoke tokens on suspend/delete, block self-lockout, and exclude OTP/token secrets | Functional tests for pagination, status transitions, secret omission, self-guard, & token revocation |
| **Businesses & Employees Admin CRUD** | **PARTIAL** (Businesses) / **MISSING** (Employees) | Paginated search/filter; create/edit/suspend/soft-delete businesses; cross-business employee CRUD & reassignment; sub-views | `P0` | Admins manage all businesses & employees without DB access; soft-delete blocks if active future bookings exist | Functional tests for business/employee CRUD, active-booking delete guard, & audit logging |
| **Categories & Professions CRUD** | **PARTIAL** (Public list only) / **MISSING** (Professions) | `parent_id`, `is_active`, `image_url`, `deleted_at` on categories; `professions` + `category_professions` tables; full CRUD & safe-delete | `P0` | Hierarchical categories & professions CRUD works; deleting linked entities warns/blocks safely | Migration up/down + functional CRUD & dependency-guard tests |
| **Bookings, Services & All-Payments Admin** | **PARTIAL** (`needs_refund` only) | Paginated cross-platform bookings/services/all-payments views; conflict detection; audited cancel/reschedule | `P0` | Admins inspect all bookings & payments regardless of status, detect overlaps, and trigger audited cancel/reschedule/refund | Functional tests for multi-filter pagination, conflict detection, and audited mutations |
| **Packages, Discounts, Campaigns, Support, Reviews, Settings, Banners** | **MISSING** | Full schema, backend CRUD/moderation/config APIs, & `/admin/*` UI | `P1` | Admin configures platform settings/banners, moderates reviews/tickets, and manages packages/discounts/campaigns | Functional API tests + Playwright admin smoke suite |
| **Standard Pagination, Search, Filter & Sort** | **MISSING** | Reusable `paginate()` utility, Vine query validator, `{ items, meta }` contract, URL-synced data table UI | `P0` | Every `/admin/*` list enforces `perPage <= 100`, returns `{ total, page, perPage, lastPage }`, & persists state across reloads | Unit tests for pagination edge cases + Playwright filter/pagination test |
| **Admin Web Frontend (`/admin/*`)** | **MISSING** | `layouts/admin.vue`, `services/admin/*`, & all `/admin/*` pages | `P0` | Complete RTL responsive Admin UI built & wired to `/admin/*` APIs | Playwright E2E admin workflow suite |
