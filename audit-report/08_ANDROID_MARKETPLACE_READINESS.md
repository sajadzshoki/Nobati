# 08 — Android & Iranian Marketplace Readiness Audit (Cafe Bazaar & Myket)

This audit evaluates the Capacitor 8 Android app (`frontend/android/` + `frontend/capacitor.config.ts`) for production release readiness on **Cafe Bazaar (کافه‌بازار)** and **Myket (مایکت)**.

> **Evidence Classification (Strict)**:
> - **[Repo-Verified]**: Directly observed in repository files, manifests, Gradle configs, and build outputs.
> - **[Externally Established Marketplace Requirement]**: Standard Android / Cafe Bazaar / Myket technical & policy criteria known prior to submission; *final authoritative portal policies must be checked directly by the owner in the Cafe Bazaar / Myket developer panels (external marketplace portals could not be queried from this sandbox).*
> - **[Owner-Confirmed Business/Legal Requirement]**: Non-technical legal, business entity, payment licensing, and store listing materials that only the product owner can supply or confirm.

---

## 1. Current Android Build & Device Evidence `[Repo-Verified]`
- **Package / App ID**: `app.nobati.mobile` (`frontend/capacitor.config.ts`, `android/app/build.gradle`, `strings.xml`)
- **App Name**: `نوبتی` (`strings.xml`)
- **SDK Levels (`variables.gradle`)**: `minSdkVersion = 24` (Android 7.0), `compileSdkVersion = 36`, `targetSdkVersion = 36` (Android 16), Java 21 (`capacitor.build.gradle`).
- **Version (`build.gradle`)**: `versionCode 1`, `versionName "1.0"`.
- **Current Build Status**: **BROKEN** — `npm run generate:mobile` fails (`exit 2`) on `app/pages/login/otp.vue(122,12): TS2322`.
- **Native Build Execution**: **UNVERIFIED** — Java JDK, Gradle wrapper execution, and Android SDK/ADB are absent in this sandbox.
- **Last Recorded Emulator Run (`frontend/android-run-report.json`)**: **4 PASS / 5 FAIL** (booking-to-checkout, cold-start return, cancel checkout, duplicate return, and UI logout all failed).

---

## 2. Technical & Compliance Readiness Findings

### `AND-01` — Release Signing Config, R8/ProGuard Shrinking, & Build Pipeline Unconfigured `[Repo-Verified]`
- **Severity**: **CRITICAL**
- **Exact File & Line**: `frontend/android/app/build.gradle:21-25`
- **Description**: `buildTypes.release` has **no `signingConfig`** (no release keystore setup) and sets **`minifyEnabled false`** (no R8 obfuscation/shrinking). Additionally, `generate:mobile` fails at Nuxt build stage (`FE-09`).
- **Why it matters**: Cafe Bazaar and Myket require a release-signed APK/AAB signed with the developer's permanent release keystore (losing or changing the keystore blocks future app updates). Unminified builds bloat APK size and expose debug symbols.
- **Recommended fix**: Fix `TS2322`, configure Gradle release `signingConfig` reading keystore credentials from environment/CI secrets (never committed!), enable `minifyEnabled true` + `shrinkResources true` with tested ProGuard rules, and test `./gradlew bundleRelease` / `assembleRelease` on a clean device.

### `AND-02` — Legacy Package Directory `java/app/vaqtino/mobile/MainActivity.java` `[Repo-Verified]`
- **Severity**: **LOW**
- **Exact File & Line**: `frontend/android/app/src/main/java/app/vaqtino/mobile/MainActivity.java:1`
- **Description**: `MainActivity.java` declares `package app.nobati.mobile;`, yet the file path on disk is still `src/main/java/app/vaqtino/mobile/MainActivity.java`. While `javac` compiles it, IDEs, Gradle linters, and future native plugin/store checks expect folder paths to match Java package names.
- **Recommended fix**: Move `MainActivity.java` to `src/main/java/app/nobati/mobile/MainActivity.java` and remove the empty `app/vaqtino/` directory.

### `AND-03` — Missing Location Permissions Breaks "نزدیک شما" (Nearby) on Android `[Repo-Verified]`
- **Severity**: **HIGH**
- **Exact File & Line**: `frontend/android/app/src/main/AndroidManifest.xml:48-51`, `frontend/app/utils/device-coords.ts`
- **Description**: Only `android.permission.INTERNET` is declared in `AndroidManifest.xml`. `ACCESS_COARSE_LOCATION` and `ACCESS_FINE_LOCATION` are omitted. On Android WebView, `navigator.geolocation` requires manifest location permissions (plus WebView runtime permission prompt handling in `BridgeWebChromeClient` / `@capacitor/geolocation`).
- **Why it matters**: "نزدیک شما" and "نزدیک من" search filters silently return empty results on every Android device.
- **Recommended fix**: Either declare `ACCESS_COARSE_LOCATION` (+ optional `ACCESS_FINE_LOCATION`) and integrate `@capacitor/geolocation` with clear Persian rationale UI before prompting, OR explicitly replace silent geolocation with city/neighborhood selection (which also avoids unnecessary location-permission scrutiny during Cafe Bazaar/Myket review!).

### `AND-04` — Hardware Back Button Broken in Bundled Mobile App (`@vite-ignore`) & `allowBackup="true"` `[Repo-Verified]`
- **Severity**: **HIGH**
- **Exact File & Line**: `frontend/app/services/native/system-back.ts:44`, `frontend/android/app/src/main/AndroidManifest.xml:5`
- **Description**:
  1. `system-back.ts` prevents Vite from bundling `@capacitor/app` via `@vite-ignore`, breaking Android Back button handling (`FE-07`).
  2. `AndroidManifest.xml` has `android:allowBackup="true"` (`SEC-07`).
  3. Notice `android/app/src/main/res/xml/network_security_config.xml` properly forbids cleartext (`cleartextTrafficPermitted="false"`), and `capacitor.config.ts` gates `CAPACITOR_DEV_HTTP` cleanly—this is a **verified strength**.
  4. Verify `targetSdkVersion = 36` edge-to-edge behavior: Android 15/16 forces edge-to-edge on `targetSdk >= 35`; verify on a real Android 15/16 emulator that WebView `env(safe-area-inset-top/bottom)` actually receives non-zero insets under `AppTheme.NoActionBarLaunch` / `BridgeActivity`! (Currently **UNVERIFIED** on Android 15/16.)
- **Recommended fix**: Fix `system-back.ts` static import, set `android:allowBackup="false"`, and visually verify `targetSdk 36` status/navigation bar insets on Android 15/16 emulator.

### `AND-05` — Missing Privacy Policy, Terms of Service, & In-App Account Deletion `[Repo-Verified + Externally Established Marketplace Requirement]`
- **Severity**: **CRITICAL**
- **Exact File & Line**: `frontend/app/pages/login/index.vue:99-101`, `frontend/app/pages/profile/index.vue`, `frontend/app/pages/settings.vue`
- **Description**:
  1. Login page displays non-clickable text claiming users accept Terms of Service and Privacy Policy (`قوانین استفاده و حریم خصوصی`), with no accessible pages or URLs.
  2. There is no user account deletion flow in-app or via API.
  3. `[Externally Established Marketplace Requirement]`: Both Cafe Bazaar and Myket require an accurate **Privacy Policy** (disclosing phone number, location if requested, avatar uploads, and payment redirect) and enforce user-data/privacy transparency; account-based apps are routinely rejected if privacy disclosures or account deletion/support contact paths are missing.
- **Recommended fix**: Publish hosted Privacy Policy & Terms URLs + in-app viewer links on `/login` and `/settings`, add support contact info, and implement an authenticated account deletion (or anonymization) endpoint + UI confirmation flow.

### `AND-06` — Payment Gateway Policy Check: Zarinpal vs Cafe Bazaar / Myket In-App Billing `[Externally Established + Owner-Confirmed]`
- **Severity**: **HIGH** (Policy Verification Gate)
- **Exact File & Line**: `backend/app/services/payments/zarinpal_gateway.ts`, `frontend/app/pages/booking/index.vue:166`, `frontend/app/utils/capacitor.ts`
- **Description**: Nobati uses Zarinpal via `@capacitor/browser` (`Chrome Custom Tabs`) with `nobati://payments/return?rid=...` deep link return.
  - `[Externally Established Marketplace Requirement]`: Cafe Bazaar (Pardakht / Poolakey) and Myket IAP rules strictly prohibit third-party payment gateways for **digital goods/subscriptions consumed inside the app**, whereas **physical/in-person real-world services** (barber, clinic, beauty salon appointments) are typically permitted to use external PSPs like Zarinpal—*provided* the app description, business category, and payment flow clearly reflect real-world offline services (and sometimes require Shaparak/Enamad/company verification with the marketplace).
  - `[Owner-Confirmed Business/Legal Requirement]`: Owner must confirm business registration, Enamad / Zarinpal merchant approval for `app.nobati.mobile`, and explicitly confirm Cafe Bazaar / Myket approval for Zarinpal on physical-service bookings in their developer panel prior to submission.

### `AND-07` — Missing Marketplace Compliance & UX Hygiene `[Repo-Verified + Owner-Confirmed]`
- **Severity**: **MEDIUM**
- **Description**:
  1. **Placeholder / "Coming Soon" Screens**: Employee Mode (`employee/*` 4 tabs) renders `<AppPlaceholderPage>` ("به زودی") and Owner Manage renders locked "در فازهای بعدی" items. `[Externally Established Marketplace Requirement]`: Cafe Bazaar & Myket reject apps containing unfinished placeholder tabs, dead buttons (`CustomerHomeHeader.vue` bell icon `FE-01`), or test/demo accounts visible in production (`isMock` must be `false` in release build!).
  2. **Release Build Verification**: Must verify `CAPACITOR_BUILD=1 NUXT_PUBLIC_API_MODE=api NUXT_PUBLIC_API_BASE_URL=https://api.nobati.app` (no `10.0.2.2` or `127.0.0.1` in production bundle!).
  3. **Store Assets & Identity**: `[Owner-Confirmed]` Need Cafe Bazaar & Myket screenshots (Persian, RTL, real data—not lorem/mock placeholders if restricted), feature graphic, app icon review (currently Capacitor defaults / generated assets in `mipmap-*`), Persian store description, support phone/email, and Iranian corporate/individual developer KYC verification.
  4. **Crash / Analytics / Update Prompt**: Optional Cafe Bazaar/Myket update SDK or graceful version-check endpoint (not present).

---

## 3. Cafe Bazaar & Myket Go / No-Go Checklist

| Check | Classification | Status | Notes |
|---|---|---|---|
| Production build (`generate:mobile`) succeeds with `apiMode=api` & HTTPS URL | Repo-Verified | **FAIL** | Blocked by `TS2322` in `login/otp.vue` |
| Release signing keystore & `minifyEnabled true` | Repo-Verified | **FAIL** | Missing `signingConfig` & `minifyEnabled false` |
| No cleartext HTTP (`usesCleartextTraffic=false`) in release | Repo-Verified | **PASS** | Gated to `src/debug` only |
| Hardware Back button & deep link return (`nobati://`) work end-to-end | Repo-Verified | **FAIL** | `system-back.ts` `@vite-ignore` bug; 5/9 emulator tests failed |
| Zero placeholder tabs / dead buttons in release UI | Repo-Verified | **FAIL** | 4 Employee placeholder pages + dead home bell button |
| Privacy Policy + Terms of Service + Account Deletion | Repo-Verified + Marketplace | **FAIL** | Completely missing |
| Zarinpal external PSP allowed for physical appointments | Owner-Confirmed + Marketplace | **PENDING** | Requires Zarinpal merchant + Bazaar/Myket policy confirmation |
| Developer KYC, Enamad, Store screenshots & Persian listing | Owner-Confirmed | **PENDING** | Not in repo |
