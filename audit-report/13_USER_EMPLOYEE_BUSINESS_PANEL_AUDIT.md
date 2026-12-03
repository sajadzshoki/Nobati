# 13 — User, Employee & Business Panels Audit

This audit independently evaluates the **three mandatory V1 user-facing panels** (Customer, Employee, and Business Owner) across navigation, pages, dashboards, workflows, CRUD, permissions, API integration, states, and responsiveness.

---

## 1. Cross-Panel Role & RBAC Architecture Assessment

- **Current Model (`backend/app/services/auth/auth_service.ts:127-149`, `frontend/app/composables/useUserMode.ts`)**:
  - A single user account (`users` table) dynamically derives capabilities at request time: `customer` (always), `owner` (`businesses.owner_user_id = user.id`), and `employee` (`employees.user_id = user.id`).
  - Frontend `AppModeSwitcher.vue` and `guard.global.ts` separate mode switching and landing routes (`/` for customer, `/owner` for business, `/employee` for employee).
- **Verified Architectural Gaps**:
  1. **`business_members` Disconnection (`DB-02`)**: `employees` and `businesses` drive capabilities while `business_members` is written by `EmployeeInviteService` and ignored by `AuthService` & `OwnerAccess`.
  2. **Missing Admin Capability (`ADMIN-01`)**: System admins have no mode/panel route or capability token in `/auth/me`.
  3. **Client-Side Only Role Guard Reliance Risk**: Frontend routes use `definePageMeta({ capability: ... })`, which is UX-only; backend MUST enforce `assertOwnsBusiness` / `employee` ownership / `systemAdmin` on every endpoint (currently verified for `Owner*` & `Admin*`; **missing entirely for `Employee` workspace endpoints**).

---

## 2. Panel 1: Customer / User Panel Audit

| Area | Status | Evidence & Exact Files | Gaps / Defects |
|---|---|---|---|
| **Navigation & Layout** | **PARTIAL** | `config/navigation.ts:31-37` (5 tabs: خانه، جستجو، نوبت‌ها، نشان‌شده‌ها، پروفایل), `layouts/default.vue`, `AppBottomNavigation.vue` | Responsive mobile-first RTL layout works well; `CustomerHomeHeader.vue:74` has dead bell button with fake accent dot (`FE-01`); `AppHeader.vue:38` omits `:src="user.avatarUrl"`. |
| **Auth & Onboarding** | **BROKEN** / **PARTIAL** | `pages/login/index.vue`, `pages/login/otp.vue` | `login/otp.vue:122` fails `TS2322` blocking all builds (`FE-09`); login legal text ("قوانین استفاده / حریم خصوصی") is non-clickable (`AND-05`); web stores token in JS-readable cookie (`SEC-06`). |
| **Dashboard / Home Discovery** | **PARTIAL** | `pages/index.vue`, `useCustomerDiscovery.ts`, `useRecentlyViewed.ts` | SSR throws `[NUXT_E1001]` in mock mode (`FE-08`); Nearby fails on Android without location permission (`AND-03`); `useRecentlyViewed` loses history on reload (`FE-06`). |
| **Search & Business Detail** | **PARTIAL** | `pages/search.vue`, `useSearch.ts`, `pages/business/[id].vue` | `sort=nearest` fails without `nearbyOnly` filter; 50-item truncation with no pagination (`FE-05`); `/business/:id` SSR hits `NUXT_E1001` (`FE-08`) and exposes `ownerUserId` in API (`SEC-05`). |
| **Booking Flow & Payments** | **BROKEN** / **PARTIAL** | `pages/booking/index.vue`, `success.vue`, `pages/payments/return.vue`, `useBookingFlow.ts` | `PRICE_CHANGED` infinite loop (`FE-03`); no payment retry UI for pending holds (`FE-02`); backend skips `employee_services` & same-day past-hour filtering (`BE-01`, `BE-04`); critical payment `idempotencyKey` IDOR (`SEC-02`). |
| **My Bookings (List, Detail, Cancel, Reschedule)** | **PARTIAL** | `pages/bookings/index.vue`, `[id]/index.vue`, `[id]/reschedule.vue`, `useCustomerBookings.ts` | Severe client N+1 (`4 × N` API requests in `enrich()`, `FE-04`); `detail` hides `paymentStatus` & retry CTA; `reschedule.vue` omits `{ replace: true }`; backend `cancel` lacks row lock (`BE-02`). |
| **Saved Businesses (Favorites)** | **COMPLETE** (code) / **UNVERIFIED** (DB) | `pages/saved.vue`, `useSavedBusinesses.ts`, `ApiFavoriteService`, `FavoritesController` | Clean contract; live DB execution unverified. |
| **Profile & Settings** | **PARTIAL** | `pages/profile/index.vue`, `edit.vue`, `pages/settings.vue`, `pages/notifications.vue` | Profile name edit & avatar upload/delete work (MinIO policy/error-cache gaps `BE-09`). **Missing**: Account deletion (`AND-05`), Notifications backend/UI (stubbed), Reviews submission, Support/Help, Legal pages. |

---

## 3. Panel 2: Employee Panel Audit *(Mandatory V1 — Currently Unbuilt)*

| Area | Status | Evidence & Exact Files | What Is Missing for V1 |
|---|---|---|---|
| **Navigation & Layout** | **UI ONLY** | `config/navigation.ts:62-67` (4 enabled tabs: داشبورد `/employee`, برنامه `/employee/schedule`, نوبت‌ها `/employee/bookings`, بیشتر `/employee/more`) | Tabs are live in `AppBottomNavigation` whenever a user has `employee` capability, routing exclusively to placeholder pages. |
| **Employee Pages** | **UI ONLY** (Placeholder) | `frontend/app/pages/employee/index.vue`, `bookings.vue`, `schedule.vue`, `more.vue` | All 4 files render `<AppPlaceholderPage>` ("به‌زودی"). |
| **Backend Employee Workspace APIs** | **MISSING** | `backend/start/routes.ts` | **Zero** `/employee/*` endpoints exist. Only `GET /employee-invites/mine` and `POST /employee-invites/:token/accept` exist for invite acceptance. |
| **Employee Invite Acceptance UI** | **MISSING** | `frontend/app/services/owner/api-employee-management-service.ts` | No UI page or banner for an invited user to view pending invitations (`GET /employee-invites/mine`) and accept/decline (`POST /employee-invites/:token/accept`). |
| **Employee Dashboard** | **MISSING** | None | Needs today's schedule, next appointment, today/upcoming/pending counts, and multi-business selector if employed at >1 business. |
| **Employee Schedule & Availability** | **MISSING** | None | Needs read/request-update view of effective weekly working hours (`business_availabilities` + `employee_availability_overrides`), break times, and time-off/unavailable markers (respecting business policy). |
| **Employee Bookings Workflow** | **MISSING** | None | Needs paginated list of bookings assigned to `employeeId`, filter by date/status (`today`, `upcoming`, `past`), detail view (customer name/service/notes, masking sensitive data), and allowed status transitions (`confirm`, `complete`, `no_show`, `cancel` where permitted by business/RBAC rules). |
| **Employee Profile & Business Switcher** | **MISSING** | None | `/employee/more` needs employee's job title, linked business info, assigned services list, profile settings link, and mode switcher/logout. |

---

## 4. Panel 3: Business Owner Panel Audit

| Area | Status | Evidence & Exact Files | Gaps / Defects |
|---|---|---|---|
| **Navigation & Business Switcher** | **COMPLETE** (code) | `config/navigation.ts:47-60` (3 tabs: نمای کلی, کسب‌وکارها, حساب), `OwnerBusinessSwitcher.vue`, `useBusinessContext.ts` | Well-structured multi-business context resolution. |
| **Dashboard & Overview** | **PARTIAL** | `pages/owner/index.vue`, `owner/businesses/index.vue`, `owner/business/[businessId]/index.vue`, `OwnerService.getDashboard` | `index.vue:155` has stale Phase 8 copy; `OwnerService.summaryOf` runs N+1 queries (`DB-04`). |
| **Business Registration & Profile Editing** | **BACKEND ONLY** (Create) / **MISSING** (Edit) | `OwnerController.store` (`POST /owner/businesses`) exists; `pages/owner/business/[businessId]/info.vue` is read-only | Owners **cannot** register a new business from the UI, and **cannot** edit business name, description, address, phone, coordinates, cover/logo/gallery images, `paymentMode`, `concurrentCapacity`, or `cancelMinMinutes` in UI or API. |
| **Services CRUD** | **COMPLETE** (code) / **UNVERIFIED** (DB) | `pages/owner/business/[businessId]/services/*`, `OwnerServicesController`, `ServiceManagementService` | CRUD + status toggle + active-booking delete guard align cleanly. Minor N+1 in `ServiceManagementService.view`. |
| **Employees CRUD & Service Assignment** | **BROKEN** | `pages/owner/business/[businessId]/employees/*`, `useEmployeeForm.ts`, `EmployeeManagementService.view` | **Critical Contract Bug (`BE-05`)**: backend omits `firstName`, `lastName`, `phone`, `userId`, breaking `/employees/:id/edit` in `api` mode. Also invite UI (`POST .../employees/:id/invites`) is missing in frontend (`FEAT-22`). |
| **Availability & Employee Overrides** | **PARTIAL** | `pages/owner/business/[businessId]/availability/*`, `OwnerAvailabilityController`, `AvailabilityManagementService` | UI & API align, except backend allows `enabled: true` + `intervals: []` and mutates PK `id` on `updateOrCreate` (`BE-06`). |
| **Owner Booking Management** | **MISSING** | `pages/owner/business/[businessId]/manage.vue:129` (locked "در فازهای بعدی") | **Critical Operational Gap (`FEAT-21`)**: Owners have zero UI and zero API endpoints to list business bookings, filter by date/employee/status, confirm `approval_required`/`pay_at_venue` bookings, mark `completed`/`no_show`, or cancel with refund/audit handling. |
| **Reviews, Notifications, Reports** | **MISSING** | `manage.vue:138` (locked) | No owner booking analytics/revenue summary, review replies, or booking notifications. |

---

## 5. Cross-Panel Consistency & Shared Logic Findings
1. **Validation & Policy Duplication (`TD-03`)**: Rules (`cancelMinMinutesBeforeStart`, `horizonDays`, `PRICE_MIN`) live separately in `frontend/app/utils/validation.ts`, `frontend/app/config/booking-policy.ts`, `backend/app/utils/validation.ts`, and `backend/config/booking.ts` — causing drift (`businesses.cancel_min_minutes` ignored by frontend).
2. **State Refresh Across Panels**: When an owner updates a service/employee/schedule or an employee marks a booking `completed`, Customer & Owner views must reflect updates consistently via server queries (not client-side optimistic assumptions).
3. **Loading, Error & Responsive States**: Customer and Owner panels consistently use `AppLoadingState`, `AppErrorState`, `AppEmptyState`, and `AppStickyAction`. Employee Panel currently lacks all of these because pages are placeholders.

---

## 6. Panel Completeness & Verification Matrix (Mandatory V1)

| Panel / Requirement | Status | Affected Frontend Files | Affected Backend Files | Required APIs / DB Changes | Priority | Acceptance Criteria & Required Tests |
|---|---|---|---|---|---|---|
| **Customer Panel Fixes (`FE-01`–`FE-09`, `AND-05`)** | **BROKEN** / **PARTIAL** | `login/otp.vue`, `booking/index.vue`, `bookings/[id]/index.vue`, `booking/success.vue`, `CustomerHomeHeader.vue`, `search.vue`, `legal/{privacy,terms}.vue`, `settings.vue` | `auth_service.ts`, `payment_service.ts`, `booking_service.ts`, `users_controller.ts`, `history_controller.ts` | `DELETE /users/me`, payment retry URL fix, `user_id`-scoped idempotency migration | `P0` | `typecheck`/`build`/`generate:mobile` pass; payment retry & `PRICE_CHANGED` work; `DELETE /users/me` & legal pages work. Tests: Vitest + Backend functional + Playwright E2E customer journey. |
| **Employee Panel & Invite UI (`TASK-043`)** | **MISSING** (UI Placeholders) | `pages/employee/{index,schedule,bookings,more}.vue`, `pages/invites/index.vue`, `services/employee/*` | New `employee_workspace_controller.ts`, `employee_workspace_service.ts`, `start/routes.ts` | `GET /employee/dashboard`, `GET /employee/schedule`, `GET /employee/bookings`, `POST /employee/bookings/:id/{confirm,complete,no-show}`; reconcile `business_members` (`DB-02`) | `P0` | Zero `<AppPlaceholderPage>` screens; employee accepts invite, views schedule, and updates only own assigned bookings. Tests: Backend RBAC isolation test + Playwright employee E2E. |
| **Owner Business Create/Edit (`TASK-023`)** | **PARTIAL** (Backend create only) | `pages/owner/businesses/{index,new}.vue`, `pages/owner/business/[businessId]/info.vue`, `services/owner/api-owner-service.ts` | `owner_controller.ts`, `owner_service.ts` | `PATCH /owner/businesses/:id` (with audit/activity event) | `P0` | Owners can create new business (`pending_review`) and edit approved business details in UI. Tests: Backend `OwnerController` functional test + Playwright owner edit test. |
| **Owner Employee Edit & Invite (`BE-05`)** | **BROKEN** | `pages/owner/business/[businessId]/employees/*` | `employee_management_service.ts` | Fix `EmployeeManagementService.view()` DTO (`firstName`, `lastName`, `phone`, `userId`); wire invite modal | `P0` | Editing an employee in `api` mode pre-fills all fields and saves cleanly. Tests: `owner_employees.spec.ts` + Playwright edit test. |
| **Owner Booking Management (`TASK-009`)** | **MISSING** | `pages/owner/business/[businessId]/manage.vue`, new `bookings/*` pages | New `owner_bookings_controller.ts`, `owner_booking_service.ts`, `start/routes.ts` | `GET /owner/businesses/:id/bookings` (paginated), `POST .../bookings/:bookingId/{confirm,cancel,complete,no-show}` | `P0` | Owners filter/paginate business bookings and execute status transitions under row locks. Tests: Backend concurrency/RBAC tests + Playwright owner booking E2E. |
