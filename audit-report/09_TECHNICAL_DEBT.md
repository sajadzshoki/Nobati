# 09 — Technical Debt Audit

This audit catalogs structural, architectural, documentation, and code-hygiene technical debt across `backend/` and `frontend/` (cross-referencing domain/security defects by ID without duplicating them).

---

## 1. Technical Debt Register

### `TD-01` — Legacy `waqtino` / `vaqtino` / `wq_` Naming Remnants
- **Category**: Naming & Brand Hygiene
- **Severity**: **LOW**
- **Affected Files**:
  - `backend/vaqtino.code-workspace`
  - `frontend/android/app/src/main/java/app/vaqtino/mobile/MainActivity.java`
  - `frontend/docs/waqtino-backend-data-specification.md`
  - `frontend/app/services/api/token-store.ts` (`wq_access_token`, `wq_api_session`), `useUserMode.ts` (`wq_mode`), `booking/index.vue` (`wq_pending_payment`), `useRecentlyViewed.ts` (`wq:recently-viewed`), `tokens.css` (`--wq-*`), `components/ui/Wq*.vue`, `pages/dev/design.vue:3` (`سیستم طراحی وقتی‌نو`)
- **Description**: Commit `a772d8b` renamed the product from `Waqtino/Vaqtino` to `Nobati`, leaving behind legacy workspace files, Java folder paths, user-visible string `"وقتی‌نو"` on `/dev/design`, and internal `wq_*` prefixes.
- **Why it matters**: Confuses new engineers and IDE tooling (`MainActivity.java` package/path mismatch).
- **Recommended fix**: Rename/remove `backend/vaqtino.code-workspace`, move `MainActivity.java` to `app/nobati/mobile/` (`AND-02`), remove/archive `waqtino-backend-data-specification.md`, and decide whether internal `wq_*` cookies/prefixes should be migrated or formally kept as internal identifiers.
- **Verification method**: Repo search for `vaqtino|waqtino|وقتی‌نو` returns zero user-facing or structural path hits.

### `TD-02` — Obsolete & Contradictory Documentation and Dead Config Flags
- **Category**: Documentation / Configuration Drift
- **Severity**: **MEDIUM**
- **Affected Files**:
  - `frontend/docs/waqtino-backend-data-specification.md` (describes Prisma + MongoDB schema completely unrelated to AdonisJS 6 + PostgreSQL)
  - `frontend/nuxt.config.ts:81` (`apiInternalBaseUrl` comments reference a missing Nitro `/api` proxy)
  - `backend/.env.example`, `backend/start/env.ts` (`AUTH_MODE=bearer|dual` unused)
  - `frontend/app/pages/owner/business/[businessId]/index.vue:155` (Phase 8 copy stating service/employee management is not yet active)
  - `frontend/app/composables/useRecentlyViewed.ts:4` (claims `localStorage`, uses `useState`)
  - `frontend/README.md` Phase 12 (claims `replace: true` after reschedule; `reschedule.vue:66` omits it)
- **Why it matters**: Engineers and coding agents relying on docs will implement against non-existent proxies, auth modes, or obsolete schemas.
- **Recommended fix**: Delete/archive `waqtino-backend-data-specification.md`, align `nuxt.config.ts` and `AUTH_MODE` with actual behavior (or implement them), and update stale page copy/comments.
- **Verification method**: All referenced endpoints/configs in `docs/` match actual routes and `start/env.ts` usage.

### `TD-03` — Duplicated Validation & Business Policy Logic Across Frontend and Backend
- **Category**: Architecture / Single Source of Truth
- **Severity**: **MEDIUM**
- **Affected Files**:
  - `frontend/app/utils/validation.ts` vs `backend/app/utils/validation.ts`
  - `frontend/app/config/booking-policy.ts` (`cancelMinMinutesBeforeStart: 120`, `rescheduleHorizonDays: 14`) vs `backend/config/booking.ts` (`pendingHoldMinutes: 15`, `businesses.cancel_min_minutes`)
  - `frontend/app/config/timezone.ts` (`AVAILABILITY_HORIZON_DAYS: 14`) vs `backend/app/services/bookings/booking_service.ts` (horizon unenforced)
- **Description**: Validation rules (e.g., min service price `1_000` Toman on frontend vs `0` allowed on backend) and booking policies (frontend hardcodes `120` minutes cancel window and `14` days horizon regardless of per-business `businesses.cancel_min_minutes`!) are duplicated and drifting.
- **Why it matters**: If a business configures a custom `cancel_min_minutes` in DB, the frontend UI still uses hardcoded `120` minutes (`BOOKING_POLICY.cancelMinMinutesBeforeStart`) and shows wrong enablement/error messages.
- **Recommended fix**: Expose business booking policy (`cancelMinMinutes`, `horizonDays`, `paymentMode`) in `toBusinessDto` / `Booking` DTO and consume it dynamically on the frontend instead of hardcoded constants.
- **Verification method**: Set `cancel_min_minutes = 240` on a test business and verify booking detail UI reflects the 4-hour cutoff accurately.

### `TD-04` — Lint, Prettier & Deprecated Nuxt Config Debt
- **Category**: Code Quality / Tooling
- **Severity**: **LOW**
- **Affected Files**:
  - `backend/app/controllers/payments_controller.ts:80`, `backend/app/services/payments/payment_service.ts:128,132`, `backend/tests/unit/zarinpal_gateway.spec.ts:75` (4 Prettier errors)
  - `frontend/scripts/android-book-probe.mjs`, `android-device-flows.mjs`, `android-login-probe.mjs`, `dump-otp-nodes.mjs` (9 ESLint errors)
  - `frontend/nuxt.config.ts` (`css.devSourcemap` deprecated in Nuxt 4.7; use `dev.sourcemap.css`)
- **Recommended fix**: Fix lint/Prettier violations and update `nuxt.config.ts` to `sourcemap: { client: true, server: false }` / `dev.sourcemap.css` per Nuxt 4 schema.
- **Verification method**: `npm run lint` exits `0` in both `backend/` and `frontend/` with zero deprecation warnings.

### `TD-05` — `mock` vs `api` Adapter Divergence & Placeholder Service Stubs
- **Category**: Frontend Architecture Debt
- **Severity**: **MEDIUM**
- **Affected Files**: `frontend/app/services/index.ts`, `frontend/app/services/mocks/*`, `frontend/app/services/notifications/unavailable-*`, `reviews/unavailable-*`, `chat/unavailable-*`, `frontend/app/pages/employee/*.vue`
- **Description**: A large mock subsystem (`services/mocks/*`, 13 files) uses `useCookie`/`useMockFlags` inside service methods, causing SSR `[NUXT_E1001]` errors (`FE-08`), while 3 service domains (`notifications`, `reviews`, `chat`) drop to empty `Unavailable*` stubs in `api` mode and 4 Employee routes remain `<AppPlaceholderPage>` screens.
- **Recommended fix**: Gate or decouple mock-only flags from SSR lifecycle (`FE-08`), ensure `api` mode never silently renders placeholder/mock-only features in production builds, and either build or hide incomplete employee/notification tabs until backed by APIs.
- **Verification method**: Build and boot with `NUXT_PUBLIC_API_MODE=api`; audit every visible route/tab for live API backing.

### `TD-06` — Tracked Runtime Logs & Emulator XML Artifacts in Git
- **Category**: Repo Hygiene
- **Severity**: **LOW**
- **Affected Files**: `backend/.dev-server.out.log`, `backend/.dev-server.err.log`, `backend/server_out.log`, `backend/server_err.log`, `frontend/android-run-report.json`, `frontend/android-ui*.xml`
- **Description**: Temporary dev logs and UIAutomator XML dumps are tracked in Git (see `OPS-06` / `SEC-13`).
- **Recommended fix**: Untrack via `git rm --cached` and ignore in `.gitignore`.
- **Verification method**: `git ls-files` confirms none are tracked.

### `TD-07` — Node.js Engine Version Skew (`>=24` vs LTS `v22`)
- **Category**: Toolchain / Dependencies
- **Severity**: **LOW**
- **Affected Files**: `backend/package.json`, `frontend/package.json`
- **Description**: Neither `package.json` defines an `"engines"` constraint nor does the repo have `.nvmrc` / `.node-version`. Running `npm ci` on Node `v22.22.3` triggers `EBADENGINE` warnings for `@japa/core@10.4.0` and `edge-lexer@6.0.5` (`node >=24`).
- **Recommended fix**: Standardize the target Node runtime (Node 22 LTS or Node 24) in `.nvmrc` + `package.json#engines` and verify compatibility across CI/Docker.
- **Verification method**: `npm ci` runs with zero engine warnings on the pinned Node version.

### `TD-08` — Dual Employee Account-Linking Implementations (`EMPLOYEE_LINK_ENABLED` vs `EmployeeInviteService`)
- **Category**: Backend Dead / Competing Paths
- **Severity**: **LOW**
- **Affected Files**: `backend/app/controllers/owner_employees_controller.ts`, `backend/app/controllers/employee_invites_controller.ts`, `backend/app/services/owner/employee_management_service.ts`, `backend/app/services/owner/employee_invite_service.ts`
- **Description**: Backend keeps legacy `linkAccount`/`unlinkAccount` endpoints behind `EMPLOYEE_LINK_ENABLED` alongside the newer `EmployeeInviteService` token flow, while `business_members` stays unsynchronized (`DB-02`).
- **Recommended fix**: Retire the legacy direct-phone `linkAccount` route once the invite flow is connected in the frontend, and unify `business_members` lifecycle.
- **Verification method**: Single canonical employee onboarding path tested end-to-end.
