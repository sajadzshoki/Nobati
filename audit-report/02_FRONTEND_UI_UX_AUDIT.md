# 02 — Frontend & UI/UX Audit (`frontend/`)

This audit reviews the Nuxt 4 (`4.7.1` installed / `^4.5.2` declared) + Vue 3 (`3.5.47`) + Nuxt UI (`^4.11.0`) + Tailwind CSS 4 + Capacitor 8 frontend application (`frontend/`).

## 1. Build, Typecheck, Lint & Runtime Verification Summary

| Check | Exact Command | Exit Code | Result | Evidence |
|---|---|---|---|---|
| Typecheck | `cd frontend && npm run typecheck` | `2` | **FAIL** | `app/pages/login/otp.vue(122,12): error TS2322` (`@complete="verify"` incompatible with `(number | undefined)[]`) |
| Production Web Build | `cd frontend && npm run build` | `2` | **FAIL** | Same `TS2322` in `app/pages/login/otp.vue(122,12)` + deprecated `css.devSourcemap` warning |
| Capacitor Mobile Static Build | `cd frontend && npm run generate:mobile` | `2` | **FAIL** | Same `TS2322` in `app/pages/login/otp.vue(122,12)` |
| ESLint | `cd frontend && npm run lint` | `1` | **FAIL** | 9 lint errors in `scripts/android-*.mjs` (`no-unused-vars`, `no-empty`, `no-cond-assign`) |
| Unit Tests | `cd frontend && npm test` | `0` | **PASS (partial)** | 21 unit tests passed; 8 `tests/integration/live-api.spec.ts` skipped (no backend) |
| Live Nuxt Dev SSR Probe | `npx nuxt dev --host 0.0.0.0 --port 3000` + `curl` on 13 routes | `0` (`curl`) | **WARN / PARTIAL** | Public routes return HTTP 200 (`lang="fa" dir="rtl"`); auth routes return HTTP 302 to `/login`; **6 `[NUXT_E1001]` warnings** during SSR (`useMockFlags`/`useServices` called after `await` / inside `useAsyncData`), causing `/business/biz_narenj` SSR to render error state. |

---

## 2. Frontend & UI/UX Findings

### `FE-01` — Non-Functional Notification Bell & Fake Unread Indicator on Home Header
- **Category**: UI/UX / Broken Control
- **Severity**: **MEDIUM**
- **Affected Module**: Customer Home Header
- **Exact File & Line**: `frontend/app/components/customer/CustomerHomeHeader.vue:74-85`
- **Description**: The notification bell `<button>` has no `@click` handler, is not a `<NuxtLink to="/notifications">`, and hardcodes an unread accent dot (`<span class="... bg-accent" />`).
- **Why it matters**: Users tapping the most prominent top-right button on the Home screen receive zero response, creating the impression of a frozen app and displaying a deceptive unread notification badge even when notifications do not exist.
- **Expected behavior**: Either route to `/notifications` without a fake unread dot (until live unread counts exist) or hide the button until notifications are enabled.
- **Current behavior**: Dead button with permanent red/coral dot.
- **Recommended fix**: Convert to `<NuxtLink to="/notifications">` and remove the hardcoded dot (or bind it strictly to `unreadCount > 0`).
- **Verification method**: Click/tap the bell button on `/` and confirm navigation to `/notifications` with zero fake dot.

### `FE-02` — No UI Flow to Resume/Retry Payment for Unpaid `pending` Bookings
- **Category**: Booking & Payment UX
- **Severity**: **HIGH**
- **Affected Module**: Customer Bookings / Booking Success / Booking Detail
- **Exact File & Line**: `frontend/app/pages/booking/index.vue:166-180`, `frontend/app/pages/booking/success.vue:99-117`, `frontend/app/pages/bookings/[id]/index.vue:163-185`
- **Description**: When `services.payments.initiate(...)` fails or the user leaves Zarinpal before completing payment, the booking remains `status: 'pending'` with `paymentStatus: 'pending'` during the 15-minute hold (`holdExpiresAt`). Neither `/booking/success` nor `/bookings/[id]` offers a "Pay Now / پرداخت آنلاین" action, and `/bookings/[id]` does not even display `paymentStatus` or hold expiration countdown.
- **Why it matters**: Any transient network drop during gateway redirect or accidental back-navigation strands the user in a dead-end unpaid booking while holding the slot for 15 minutes.
- **Expected behavior**: Unpaid `pending` bookings with an active hold should display payment status (`در انتظار پرداخت`), remaining hold time, and a "تکمیل پرداخت" button calling `payments.initiate` with a deterministic idempotency key (`book_${bookingId}` or stored per attempt).
- **Current behavior**: `booking/success.vue` shows an empty-state screen directing to `/bookings`, which shows the booking without any payment button.
- **Recommended fix**: Add `paymentStatus` display and a "تکمیل پرداخت" CTA on `bookings/[id]/index.vue` (and `booking/success.vue`) when `status === 'pending' && paymentStatus === 'pending'`.
- **Verification method**: Create an online-payment booking, abort before Zarinpal, open `/bookings/:id`, tap "تکمیل پرداخت", and complete payment.

### `FE-03` — `PRICE_CHANGED` Error Loop & Stale Price Submission in Booking Flow
- **Category**: Booking Flow Logic
- **Severity**: **HIGH**
- **Affected Module**: Booking Flow
- **Exact File & Line**: `frontend/app/pages/booking/index.vue:88-90, 138-149`
- **Description**: `booking/index.vue` submits `price: currentService.value.price` loaded at wizard start. If the owner updates the service price before submission, `bookings.create` returns `PRICE_CHANGED` with `suggestedPrice`. The UI displays a toast warning and pushes a `warnings` banner, **but never updates `currentService.value.price` or prompts the user to accept `suggestedPrice`**. Clicking "تأیید و ثبت رزرو" again sends the exact same stale price in an infinite loop.
- **Why it matters**: Customers cannot complete a booking whenever a service price changes mid-flow.
- **Expected behavior**: Update the displayed/submitted price to `suggestedPrice` (reloading services or storing an accepted price override) and require explicit user confirmation of the new price before resubmitting.
- **Current behavior**: Infinite `PRICE_CHANGED` failure loop on retry.
- **Recommended fix**: Store `acceptedPrice` / refresh `businessServices` when `PRICE_CHANGED` (`suggestedPrice`) arrives, show the updated price in `BookingSummary`, and submit the updated price on confirmation.
- **Verification method**: Start booking flow, update service price via owner API, submit booking, verify updated price is shown and second submit succeeds.

### `FE-04` — Severe Client N+1 Request Fan-Out in `useCustomerBookings.enrich()`
- **Category**: Performance / Network Efficiency
- **Severity**: **HIGH**
- **Affected Module**: Customer Bookings List & Detail
- **Exact File & Line**: `frontend/app/composables/useCustomerBookings.ts:57-83`
- **Description**: For every booking returned by `listMine('upcoming')` and `listMine('past')`, `enrich()` executes up to 4 parallel API calls (`getById(businessId)`, `listCategories()`, `getServiceForHistory()`, `getEmployeeForHistory()`), even when snapshots are present or multiple bookings belong to the same business.
- **Why it matters**: Opening `/bookings` with 20 bookings triggers ~60–80 concurrent HTTP requests from a mobile WebView, saturating connection pools, increasing mobile battery/data usage, and causing slow/flaky loads.
- **Expected behavior**: Backend `/bookings/mine` should include `businessName`, `categoryName`, and snapshots directly in the DTO (or frontend should deduplicate/cache `categories` and `businesses` per request batch).
- **Current behavior**: Uncached per-booking N+1 HTTP fan-out.
- **Recommended fix**: Extend backend `toBookingDto` / `BookingService.listMine` to return `businessName` + snapshots in one query, and deduplicate any fallback lookups in `useCustomerBookings`.
- **Verification method**: Inspect network tab on `/bookings` with 10+ bookings; verify 2 requests total instead of 40+.

### `FE-05` — Client-Side Search Truncates at 50 Items & `sort=nearest` Fails Without `nearbyOnly`
- **Category**: Search & Discovery
- **Severity**: **MEDIUM**
- **Affected Module**: Search Page
- **Exact File & Line**: `frontend/app/composables/useSearch.ts:55-82, 129-135`
- **Description**: (1) `executeSearch` fetches only `{ page: 1, perPage: 50 }` and has no pagination or "load more" UI; (2) `applySort` handles `case 'nearest'` using `distances.value`, which is only populated when `filters.value.nearbyOnly` is `true`! Selecting "نزدیک‌ترین" from `SearchSortSheet` without enabling the "نزدیک من" filter leaves `distances.value` empty (`Infinity` for all items), so sorting has no effect.
- **Why it matters**: Users choosing "نزدیک‌ترین" (Nearest) get un-sorted results silently, and catalogs exceeding 50 businesses lose items past index 50.
- **Expected behavior**: Populate `distances.value` whenever `sort === 'nearest'` OR `filters.nearbyOnly` is true (or support server-side sorting/pagination).
- **Current behavior**: Silent no-op for `nearest` sort without filter; hard 50-item cap.
- **Recommended fix**: Fetch `listNearby` whenever `sort.value === 'nearest' || filters.value.nearbyOnly`, and add pagination/infinite scroll or server-side sort/filter support.
- **Verification method**: Open `/search`, type a query, select sort "نزدیک‌ترین" without filter, verify `listNearby` is called and results order by distance.

### `FE-06` — `useRecentlyViewed` Claims `localStorage` Persistence but Uses Volatile `useState`
- **Category**: State Persistence / Doc Drift
- **Severity**: **LOW**
- **Affected Module**: Home Page ("اخیراً دیده‌اید")
- **Exact File & Line**: `frontend/app/composables/useRecentlyViewed.ts:4, 13-53`
- **Description**: JSDoc states recently viewed IDs are stored in `localStorage`, but implementation uses `useState<EntityId[]>('wq:recently-viewed', () => [])` with zero `localStorage` read/write and calls `refresh()` un-awaited in `trackView()`.
- **Why it matters**: Reloading the page or closing/reopening the mobile app wipes all recently viewed businesses.
- **Expected behavior**: Persist `ids` to `localStorage` (client-only with `try/catch`) or remove the claim.
- **Current behavior**: Volatile in-memory state only.
- **Recommended fix**: Sync `ids` to `localStorage` on `onMounted` / `trackView` / `clearHistory` under `import.meta.client` with safe JSON parsing.
- **Verification method**: Visit `/business/:id`, reload `/`, verify the business appears under "اخیراً دیده‌اید".

### `FE-07` — Android Hardware Back Button Broken in Production Bundles (`@vite-ignore`)
- **Category**: Native Integration / Navigation UX
- **Severity**: **HIGH**
- **Affected Module**: Capacitor Android Back Handler
- **Exact File & Line**: `frontend/app/services/native/system-back.ts:43-55`
- **Description**: `attachToPlatform()` uses `const specifier = '@capacitor/app'; await import(/* @vite-ignore */ specifier)`. Because `@vite-ignore` + variable specifier prevents Vite from bundling `@capacitor/app`, the WebView attempts a bare-specifier ES import at runtime, throws, and silently swallows the error in `catch {}`.
- **Why it matters**: On Android, hardware back press does not close open `WqSheet`/`WqConfirm` overlays or navigate `history.back()`, causing the OS to exit/minimize the app instead.
- **Expected behavior**: Static `import('@capacitor/app')` gated by `isNativePlatform()` (just like `plugins/04.deep-links.client.ts:24`) so Vite bundles the Capacitor plugin wrapper cleanly.
- **Current behavior**: Listener attachment always fails in bundled mobile builds.
- **Recommended fix**: Replace variable `@vite-ignore` import with `if (!isNativeShell()) return; const { App } = await import('@capacitor/app')`.
- **Verification method**: Build mobile bundle (`generate:mobile`), open a bottom sheet on Android, press system Back, verify sheet closes instead of exiting app.

### `FE-08` — `[NUXT_E1001]` Context Loss During SSR + `booking/index.vue` Top-Level `await`
- **Category**: SSR / Framework Correctness
- **Severity**: **HIGH**
- **Affected Module**: Nuxt SSR Hydration (`index.vue`, `search.vue`, `business/[id].vue`, `dev/design.vue`, `booking/index.vue`)
- **Exact File & Line**:
  - `frontend/app/pages/search.vue:32` (`useServices()` inside `useAsyncData` callback)
  - `frontend/app/pages/dev/design.vue:125` (`useMockFlags()` after `await useAsyncData`)
  - `frontend/app/composables/useBusinessDetails.ts:27-35` & `useCustomerDiscovery.ts:77-78` (`await import('~/utils/device-coords')` before calling `services` that call `useMockFlags()`)
  - `frontend/app/pages/booking/index.vue:46-51` (`navigateTo('/')` un-awaited + top-level `await`)
- **Description**: Live `nuxt dev` SSR probes emitted 6 `[NUXT_E1001]` warnings. In `business/[id].vue`, calling `useMockFlags()` after `await` threw `NUXT_E1001`, which `useBusinessDetails.ts` caught silently (`catch { error.value = true }`), causing SSR to render the error state (`<title>کسب‌وکار | نوبتی</title>`).
- **Why it matters**: Causes SSR/client hydration mismatches, broken SEO/SSR HTML on public business pages, and runtime warnings in server logs.
- **Expected behavior**: Capture `useServices()`, `useRuntimeConfig()`, and `useMockFlags()` synchronously at the top of `setup()` / composables before any `await`, and never call Nuxt composables inside `useAsyncData` factories or after `await`.
- **Current behavior**: `NUXT_E1001` thrown on SSR requests.
- **Recommended fix**: Capture `services` / `flags` synchronously before `await`; in `search.vue`, hoist `const services = useServices()` outside `useAsyncData`; in `booking/index.vue`, `return await navigateTo('/')`.
- **Verification method**: `curl` `/`, `/search`, `/business/biz_narenj` against `nuxt dev` and confirm zero `NUXT_E1001` warnings and full business title in SSR HTML.

### `FE-09` — TypeScript Build Blocker in `login/otp.vue` + Accessibility (`user-scalable=no`) & Minor UI Defects
- **Category**: Build / Accessibility / UI Polish
- **Severity**: **CRITICAL** (Build Blocker) / **LOW** (A11y/UI)
- **Exact File & Line**:
  - `frontend/app/pages/login/otp.vue:122` (`@complete="verify"` `TS2322` error blocking `typecheck`, `build`, `generate:mobile`)
  - `frontend/nuxt.config.ts:45` (`user-scalable=no` in `<meta name="viewport">`)
  - `frontend/app/components/app/AppHeader.vue:38` (missing `:src="user.avatarUrl"` on `<WqAvatar>`)
  - `frontend/app/pages/bookings/[id]/reschedule.vue:66` (missing `{ replace: true }` on `navigateTo`)
  - `frontend/app/pages/owner/business/[businessId]/index.vue:155` (outdated Phase 8 copy)
- **Description**:
  1. `UPinInput` `@complete` emits `(number | undefined)[]`, incompatible with `verify(value?: number[])`, breaking ALL production builds (`npm run build`, `npm run generate:mobile`) and `npm run typecheck`.
  2. `viewport` sets `user-scalable=no`, disabling pinch-to-zoom for visually impaired users (WCAG 1.4.4 failure; also flagged in mobile accessibility reviews).
  3. `AppHeader.vue` renders `<WqAvatar :name="..." size="sm" />` without `:src="user.avatarUrl"`, unlike `CustomerHomeHeader.vue`.
- **Recommended fix**:
  1. Change `verify(value?: (number | undefined)[])` in `login/otp.vue` and filter `undefined`/join safely.
  2. Remove `user-scalable=no` and `maximum-scale=1` from `nuxt.config.ts` (keep `viewport-fit=cover`).
  3. Pass `:src="user.avatarUrl"` in `AppHeader.vue`, add `{ replace: true }` in `reschedule.vue`, and update stale copy in `owner/business/[businessId]/index.vue`.
- **Verification method**: Run `npm run typecheck && npm run build && npm run generate:mobile` (all exit 0).

---

## 3. UI/UX, RTL, Design System & Persian Localization Assessment

### Strengths Observed
- **Design Tokens (`frontend/app/assets/css/tokens.css`, `main.css`)**: Clean semantic token architecture (`--wq-*` mapped to Tailwind 4 `@theme inline` and Nuxt UI `--ui-*`) with handcrafted light and dark palettes, proper status colors (`success`, `warning`, `error`, `info`), and zero external CDN font requests (bundles `@fontsource-variable/vazirmatn` locally).
- **RTL & Persian Numerals**: `<html lang="fa" dir="rtl">` confirmed at runtime; `dir-flip` utility mirrors directional icons; `t-num` enforces `tabular-nums`; phone inputs force `dir="ltr"` cleanly.
- **State Discipline**: Consistent use of `AppLoadingState`, `AppEmptyState`, `AppErrorState`, `AppOfflineBanner`/`AppOfflineState`, and `useUnsavedChangesGuard` across forms.
- **Safe-Area Handling**: `pt-safe`, `pb-safe`, and `env(safe-area-inset-*)` are consistently applied in `layouts/default.vue`, `layouts/guest.vue`, and `AppBottomNavigation.vue`.

### UX & Localization Gaps
- **Inconsistent `mock` vs `api` UX**: Employee Mode (`employee/*`) is 4 placeholder tabs; Owner Booking Management (`manage.vue`) and Business Profile Editing (`info.vue`) are locked; Reviews, Chat, and Notifications are disabled/mocked.
- **Browser Geolocation Prompt on Home Load**: `useCustomerDiscovery.loadNearby()` calls `navigator.geolocation.getCurrentPosition()` automatically on page load without a user-initiated prompt or explanation banner when permission is denied.
- **Deprecated Nuxt Config Option**: `css.devSourcemap` triggers build warnings on every run (should be `dev.sourcemap.css`).
