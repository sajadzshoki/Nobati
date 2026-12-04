# 00 — Executive Summary (`Nobati` / نوبتی)

**Audit Scope**: Full-stack, evidence-based, read-only audit of `sajadzshoki/Nobati` (`arena/63658733-nobati` @ commit `a772d8b`), covering `frontend/` (Nuxt 4 + Nuxt UI + Capacitor 8), `backend/` (AdonisJS 6 + Lucid + PostgreSQL + MinIO + Kavenegar/Zarinpal), database schema, security, QA/testing, production deployment, Android marketplace readiness (Cafe Bazaar & Myket), and the **Mandatory V1 Scope Expansion** (Complete Centralized Admin Panel, Complete Customer/Employee/Business Panels, Strict Dev/Prod Environment Switching, User Activity Tracking, Admin Audit Logs, and Campaign/Segmentation Readiness).

---

## 1. Release Readiness Verdict

### **VERDICT: NO-GO (Not Ready for Production Web or Cafe Bazaar / Myket Release)**

Nobati has a strong foundational architecture (clean RTL Persian design system, structured AdonisJS service layer, opaque Zarinpal payment-return pattern, and Capacitor secure storage). However, under both baseline engineering standards and the **mandatory V1 scope**, it is **not releasable**:

1. **Frontend & Mobile Builds Are Broken**: `npm run typecheck`, `npm run build`, and `npm run generate:mobile` all fail (`exit 2`) on `frontend/app/pages/login/otp.vue:122` (`TS2322`).
2. **Critical Security & Fail-Safe Vulnerabilities**:
   - Non-atomic OTP verification allows concurrent replay & brute-force (`SEC-01`).
   - Global `idempotencyKey` lookup in `PaymentService.initiate` causes cross-user IDOR and omits booking status/hold guards (`SEC-02`).
   - `fakeCheckout` has reflected XSS (`SEC-03`); default CORS reflects any origin with credentials (`SEC-04`).
   - **Silent Production Mock Fallback (`ENV-01`)**: `sms_factory.ts`, `zarinpal_gateway.ts`, and `object_storage.ts` silently fall back to `FakeSmsProvider`, `FakeZarinpalGateway`, and `FakeObjectStorage` even when `NODE_ENV=production` if credentials are missing or `*_DRIVER=fake` is set!
3. **Mandatory V1 Panel & Admin Gaps**:
   - **Admin Panel (`12`)**: Frontend Admin UI is **100% missing** (`0` pages); backend covers only 7 minimal ops routes (`.limit(100)`, no pagination/search, no Users, Employees, Categories, Professions, Bookings, Packages, Discounts, Support, Reviews, Banners, or Settings management).
   - **Employee Panel (`13`)**: All 4 `/employee/*` tabs render `<AppPlaceholderPage>` ("به‌زودی") with zero backend workspace endpoints.
   - **Business Owner Panel (`13`)**: Missing Owner Booking Management (`manage.vue` locked), Business Profile Edit/Create UI (`info.vue` read-only), and Employee Edit crashes/breaks in `api` mode (`BE-05`).
   - **Customer Panel (`13`, `02`)**: `PRICE_CHANGED` infinite loop (`FE-03`), no "Pay Now" resume UI (`FE-02`), dead home bell button (`FE-01`), client `4 × N` N+1 fan-out (`FE-04`).
4. **User Activity, Audit Logs & Campaign Readiness (`15`)**: Zero `user_activity_events` tracking, no deterministic `registration_seq` for "first 100 users" cohorts, no packages/discounts/campaigns schema, and `admin_audit_events` only covers 5 strings across 2 actions without before/after diffs or DB immutability.
5. **Cafe Bazaar / Myket & QA Blockers (`08`, `06`)**: No Privacy Policy, Terms of Service, or Account Deletion (`AND-05`); no Android release signing or R8 shrinking (`AND-01`); broken hardware Back button in bundled builds (`FE-07`); missing Android location permissions (`AND-03`); 5/9 failing checks in `android-run-report.json` (`QA-02`); and 18 DB functional + 8 integration + 6 Playwright E2E tests unexecuted in sandbox due to missing Postgres/Android SDK.

---

## 2. Findings Count by Severity

*(78 unique canonical findings across Reports `02`–`09`, `12`, `14`, `15`; zero duplicates.)*

| Severity | Frontend (`02`) | Backend (`03`) | Database (`04`) | Security (`05`) | QA (`06`) | Ops (`07`) | Android (`08`) | Tech Debt (`09`) | Admin (`12`) | Env/Mock (`14`) | Activity/Audit (`15`) | **Total** |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **CRITICAL** | 1 | 1 | 0 | 2 | 0 | 0 | 2 | 0 | 1 | 1 | 0 | **8** |
| **HIGH** | 5 | 2 | 2 | 5 | 2 | 2 | 3 | 0 | 3 | 2 | 2 | **28** |
| **MEDIUM** | 2 | 6 | 3 | 5 | 1 | 3 | 1 | 3 | 1 | 2 | 1 | **28** |
| **LOW** | 1 | 1 | 1 | 2 | 1 | 1 | 1 | 5 | 0 | 0 | 0 | **13** |
| **INFORMATIONAL** | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | **1** |
| **Total** | **9** | **10** | **6** | **15** | **4** | **6** | **7** | **8** | **5** | **5** | **3** | **78** |

---

## 3. Master Action Plan Tasks by Priority (`10_MASTER_ACTION_PLAN.md`)

| Priority | Meaning | Task Count |
|---|---|---:|
| **P0** | Mandatory V1 release blockers (build, critical security, fail-safe env guards, core panel completeness, centralized Admin CRUD/pagination, activity/audit logs, store compliance) | **20** |
| **P1** | High-impact V1 completeness, concurrency, performance, campaigns/commercial/content/support modules, & native Android readiness | **17** |
| **P2** | Reliability, observability (`/ready`, alerts), indexes/`CHECK` constraints, expanded test coverage, & UX polish | **11** |
| **P3** | Low-priority code hygiene, lint/Prettier fixes, and legacy naming cleanup | **5** |
| **Total** | | **53** |

---

## 4. Top 10 Highest-Leverage Actions

1. **Fix `login/otp.vue:122` `TS2322` build blocker** (`TASK-001`) so `typecheck`, `build`, and `generate:mobile` pass.
2. **Harden OTP (`verifyOtp` atomic lock), Payment Initiation (IDOR + `(user_id, idempotency_key)` + hold/lock guards), XSS, CORS, & Public DTOs** (`TASK-002`, `TASK-003`, `TASK-005`, `TASK-006`).
3. **Enforce Fail-Closed Production Environment Guards** (`TASK-044`) so `NODE_ENV=production` / `CAPACITOR_BUILD=1` can never fall back to fake SMS, fake payments, fake storage, or `mock` UI mode.
4. **Fix Broken Core `api`-Mode Flows**: `EmployeeManagementService.view()` missing fields (`TASK-004`), `PRICE_CHANGED` loop & "Pay Now" resume UI (`TASK-007`), and `[NUXT_E1001]` SSR warnings (`TASK-014`).
5. **Complete All Three Mandatory V1 User Panels**: Build the Employee Panel + Invite UI (`TASK-043`), Owner Booking Management (`TASK-009`), and Owner Business Create/Edit UI (`TASK-023`).
6. **Build Admin RBAC, Pagination Framework, User Activity Tracking (`registration_seq`), & Immutable Audit Logs** (`TASK-045`, `TASK-046`, `TASK-047`).
7. **Build Complete Centralized Admin Panel (Backend APIs + `/admin/*` UI)** covering Users, Businesses, Employees, Categories, Professions, Bookings, Services, Payments, and Audit Logs (`TASK-048`, `TASK-049`, `TASK-050`), followed by Packages/Discounts/Campaigns & Support/Reviews/Config (`TASK-051`, `TASK-052`).
8. **Publish Privacy Policy, Terms of Service, & Account Deletion (`DELETE /users/me`)** (`TASK-008`).
9. **Fix Android Native Blockers & Pass All 9 Device Flows** (`TASK-010`, `TASK-013`: `system-back.ts`, `allowBackup="false"`, release keystore + R8, location/Nearby UX).
10. **Provision CI/CD, PostgreSQL/MinIO, & Scheduled `jobs:process` Worker** (`TASK-015`) so all 18 DB tests, 8 integration tests, and Playwright E2E suites run automatically with zero silent skips.

---

## 5. Summary of Executed vs. Unverified Areas

- **Executed in sandbox**: `backend` `typecheck` (PASS), `build` (PASS), `lint` (FAIL: 4 errors), `npm test` (without env: FAIL; with test env: 28 PASS / 18 DB tests SKIPPED), `npm audit` (20 vulns); `frontend` `typecheck` (FAIL), `build` (FAIL), `generate:mobile` (FAIL), `lint` (FAIL: 9 errors), `npm test` (21 PASS / 8 integration SKIPPED), `npm audit` (7 vulns), live `nuxt dev` SSR `curl` probe (HTTP 200/302 OK, 6 `[NUXT_E1001]` warnings).
- **Unverified at runtime (missing sandbox services)**: Live PostgreSQL migrations/constraints/concurrency, Adonis 18 DB functional tests, `live-api.spec.ts`, Playwright E2E `api-flows.spec.ts`, live Kavenegar SMS delivery, live Zarinpal sandbox/production transactions, live MinIO S3 upload/read, Android Gradle release build & ADB/emulator flows, and iOS Xcode builds.
- **Externally / Owner-Gated**: Cafe Bazaar & Myket portal approval for Zarinpal PSP on physical-service bookings, Enamad/KYC documentation, legal Privacy/Terms copy, and store listing assets.
