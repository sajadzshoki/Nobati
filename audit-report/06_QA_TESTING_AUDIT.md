# 06 — QA & Testing Audit

This audit records the exact test infrastructure, executed commands, actual pass/fail/skip results, coverage gaps, and test quality risks across backend, frontend, and native Android automation.

## 1. Executed Test & Quality Checks Matrix

*(Only commands actually executed in this workspace are reported as passed/failed.)*

| Suite / Check | Directory | Exact Command | Exit Code | Actual Result | Notes / Root Cause |
|---|---|---|---|---|---|
| Backend Typecheck | `backend/` | `npm run typecheck` | `0` | **PASS** | Clean TypeScript check |
| Backend Build | `backend/` | `npm run build` | `0` | **PASS** | Clean build |
| Backend Lint | `backend/` | `npm run lint` | `1` | **FAIL** | 4 Prettier errors (`payments_controller.ts:80`, `payment_service.ts:128,132`, `zarinpal_gateway.spec.ts:75`) |
| Backend Tests (bare) | `backend/` | `npm test` | `1` | **FAIL** | `EnvValidationException` (no `.env` file present; `DB_*`/`APP_KEY` unset) |
| Backend Tests (test env) | `backend/` | `NODE_ENV=test ... node ace test` | `0` | **28 PASS, 18 SKIP** | Unit & non-DB tests passed; all 18 DB-dependent functional tests (`auth_booking`, `booking_payment`, `admin_invites_nearby`) skipped because PostgreSQL is unavailable in sandbox |
| Frontend Typecheck | `frontend/` | `npm run typecheck` | `2` | **FAIL** | `app/pages/login/otp.vue(122,12): TS2322` |
| Frontend Web Build | `frontend/` | `npm run build` | `2` | **FAIL** | Blocked by `login/otp.vue(122,12): TS2322` |
| Frontend Mobile Build | `frontend/` | `npm run generate:mobile` | `2` | **FAIL** | Blocked by `login/otp.vue(122,12): TS2322` |
| Frontend Lint | `frontend/` | `npm run lint` | `1` | **FAIL** | 9 ESLint errors in `scripts/android-*.mjs` |
| Frontend Vitest | `frontend/` | `npm test` | `0` | **21 PASS, 8 SKIP** | 21 unit tests passed (`api-http-error-map`, `create-booking-response`, `payment-return`, `token-store-no-localstorage`); 8 `tests/integration/live-api.spec.ts` skipped (no live backend/Postgres) |
| Frontend Playwright E2E | `frontend/` | Not run (`tests/e2e/api-flows.spec.ts`) | N/A | **NOT EXECUTED** | Requires live AdonisJS + PostgreSQL + built/running Nuxt app (`test.skip` when unreachable) |
| Android Emulator Flows | `frontend/` | Not run (`scripts/android-device-flows.mjs`) | N/A | **NOT EXECUTED** (prior repo report shows **4 PASS / 5 FAIL**) | No Android SDK/ADB/AVD in sandbox; tracked `frontend/android-run-report.json` shows 5 of 9 scenarios failed in developer's last emulator run |

---

## 2. QA & Testing Findings

### `QA-01` — Zero Effective End-to-End / DB Integration Verification in Current CI State
- **Category**: Test Execution & Coverage
- **Severity**: **HIGH**
- **Affected Module**: `backend/tests/functional/*`, `frontend/tests/integration/*`, `frontend/tests/e2e/*`
- **Exact File & Line**: `backend/tests/helpers/db.ts`, `frontend/tests/integration/live-api.spec.ts:44`, `frontend/tests/e2e/api-flows.spec.ts:144`
- **Description**: All 18 backend functional tests, 8 frontend live-API integration tests, and 6 Playwright E2E tests silently skip when PostgreSQL or the backend server is unreachable (`return` / `skipIf(!ready)` / `test.skip`). Combined with no `.github/workflows/` CI pipeline in the repo, broken contracts (`BE-05` missing `firstName`/`lastName` in `EmployeeManagementService.view`) and build failures (`FE-09` `TS2322`) went undetected.
- **Why it matters**: Passing `npm test` exit code `0` gives a false green signal even when 100% of DB, payment, booking, and UI flows are unexecuted or broken.
- **Recommended fix**: Add a GitHub Actions (or CI) workflow spinning up PostgreSQL + MinIO services, running `backend` migrations/tests (`--fail-on-skip` in CI), running `frontend` `lint`, `typecheck`, `build`, `generate:mobile`, and Playwright E2E against the live backend.
- **Verification method**: CI fails automatically on any skipped integration suite, lint error, or `vue-tsc` error.

### `QA-02` — Tracked `android-run-report.json` Proves 5/9 Android Flows Failed Prior to Handoff
- **Category**: Native Android QA Evidence
- **Severity**: **HIGH**
- **Affected Module**: Android Booking, Payment Return, Logout
- **Exact File & Line**: `frontend/android-run-report.json:1-56`, `frontend/scripts/android-device-flows.mjs`
- **Description**: The committed emulator run report records failures in:
  1. `UI book → Browser.open → fake checkout` (stuck on "نوبت‌های من" / failed to complete booking tap path)
  2. `Cold-start: UI to checkout before kill`
  3. `Cancel payment from fake checkout`
  4. `Duplicate payment return idempotent` (`adb shell am start ... -p com.android.chrome` syntax failed on `/system/bin/sh: -p: inaccessible or not found`)
  5. `Logout clears token + protected routes need login` (`logoutTap=false; tokenGone=false; needsLogin=false`)
- **Why it matters**: Even the project's own last recorded native Android test run had a 55% failure rate and remained unresolved in the repository.
- **Recommended fix**: Fix `android-device-flows.mjs` cross-platform portability & ADB commands, resolve the underlying Android navigation/logout/booking issues, and re-run all 9 scenarios on an Android emulator/real device until 9/9 pass.
- **Verification method**: Updated `android-device-flows.mjs` exits `0` with 9/9 `ok: true`.

### `QA-03` — Major Coverage Gaps in Unit, Component, and Concurrency Tests
- **Category**: Missing Test Coverage
- **Severity**: **MEDIUM**
- **Affected Module**: Backend & Frontend Tests
- **Description**:
  - **Backend missing tests**: (1) Concurrent OTP `verifyOtp` race test (`SEC-01`); (2) Cross-user `PaymentService.initiate` `idempotencyKey` test (`SEC-02`); (3) Concurrent double-booking race test (`employeeId` vs `null` `DB-03`); (4) `OwnerEmployeesController` edit-flow DTO contract test asserting `firstName`/`lastName`/`phone` (`BE-05`); (5) `AvailabilityQueryService` same-day past-slot filtering (`BE-04`); (6) `jobs:process` concurrent hold expiry; (7) `MinioObjectStorage` integration test.
  - **Frontend missing tests**: Zero component/composable unit tests for `useBookingFlow`, `useCustomerBookings`, `useEmployeeForm`, `useSearch`, `useAuth`, `useUserMode`, `validation.ts`, or `mock` vs `api` parity tests! Only 4 narrow utility unit specs exist (`api-http-error-map`, `create-booking-response`, `payment-return`, `token-store-no-localstorage`).
- **Recommended fix**: Add Vitest tests for `validation.ts`, `useEmployeeForm` + `ApiEmployeeManagementService` contract, `useBookingFlow` (`PRICE_CHANGED`), and Adonis functional concurrency/authz tests.
- **Verification method**: `npm test` in both projects covers all critical user journeys and edge cases without silent skips in CI.

### `QA-04` — Hardcoded Windows Paths & Lint Errors in `frontend/scripts/android-*.mjs`
- **Category**: Test Tooling Maintainability
- **Severity**: **LOW**
- **Exact File & Line**: `frontend/scripts/android-device-flows.mjs:9-17`, `android-book-probe.mjs`, `android-login-probe.mjs`, `dump-otp-nodes.mjs`
- **Description**: Scripts hardcode `D:/dev/nobati`, `adb.exe`, `powershell.exe` and produce all 9 ESLint errors reported by `npm run lint` (`exit 1`).
- **Recommended fix**: Use `process.platform`, `path.resolve`, `setTimeout` from `node:timers/promises`, and fix all 9 ESLint errors so `npm run lint` passes with exit code `0`.
- **Verification method**: `cd frontend && npm run lint` exits `0`.
