# Nobati V1 Release & Store Compliance Checklist (`U-43` / `M5`)

## 1. Infrastructure & Security Sign-Off
- [ ] Copy `docs/ci-workflow.yml` to `.github/workflows/ci.yml` (requires GitHub `workflows` permission).
- [ ] PostgreSQL migrations `001`–`027` applied cleanly (`node ace migration:run --force`).
- [ ] Background job worker running continuously (`node ace jobs:process --watch --interval=60`) with `FOR UPDATE SKIP LOCKED`.
- [ ] Fail-closed production env verified (`SMS_DRIVER=kavenegar`, `ZARINPAL_DRIVER=live`, `MINIO_DRIVER=minio`, explicit `CORS_ORIGINS`, `AUTH_MODE=dual`).
- [ ] Security headers verified on API `/health` and Web SSR `/` (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, `Content-Security-Policy`).

## 2. Android Release Build & Device Verification
- [ ] Keystore provisioned via `NOBATI_KEYSTORE_PATH`, `NOBATI_KEYSTORE_PASSWORD`, `NOBATI_KEY_ALIAS`, `NOBATI_KEY_PASSWORD`.
- [ ] `AndroidManifest.xml` confirms `android:allowBackup="false"`, `android:usesCleartextTraffic="false"`, `ACCESS_COARSE_LOCATION`, and restricted deep link (`nobati://payments/return`).
- [ ] `./gradlew assembleRelease bundleRelease` succeeds with R8 (`minifyEnabled true`, `shrinkResources true`).
- [ ] `node frontend/scripts/android-device-flows.mjs` passes **9/9** checks (`ok: true`) on Android emulator.

## 3. Cafe Bazaar / Myket & Payment Policy Compliance (`U-43` Owner Gate)
- [ ] Written Cafe Bazaar / Myket policy approval obtained for Zarinpal PSP usage on **physical offline service bookings** (non-digital goods exemption).
- [ ] Business Enamad / KYC documents and contact phone verified on public website & `/legal/{terms,privacy}`.
- [ ] In-app account deletion (`DELETE /users/me`) verified from `/settings`.
- [ ] Persian store listing assets prepared: app icon (512x512), feature banner, 4–8 phone screenshots, Persian short & full descriptions, and release `versionCode` / `versionName`.
