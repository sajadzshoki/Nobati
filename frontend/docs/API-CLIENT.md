# لایهٔ اتصال به API واقعی (`app/services/api`)

مرجع endpointها: `D:\dev\vaqtino-back\docs\API-IMPLEMENTATION.md`. این سند فقط
سمت فرانت‌اند را نگاشت می‌کند — کدام کلاس `Api*Service` کدام endpoint را
صدا می‌زند و وضعیتش چیست.

## زیرساخت مشترک

| فایل | نقش |
| --- | --- |
| `app/services/api/token-store.ts` | وب: کوکی؛ native: Keystore/Keychain (`capacitor-secure-storage-plugin`) + مهاجرت از Preferences. **هرگز localStorage**. |
| `app/services/api/http-client.ts` | `ApiHttpClient` — `$fetch` + Bearer + `mapHttpError`. |
| `app/utils/capacitor.ts` | `isNativePlatform`، `openExternalUrl`، استخراج `rid`، تشخیص URL بازگشت. |
| `app/utils/payment-return.ts` | `resolvePaymentReturn` — منطق خالص نتیجهٔ پرداخت (قابل‌تست). |
| `app/plugins/04.deep-links.client.ts` | `appUrlOpen` / launch URL → `/payments/return?rid=`. |

## نگاشت سرویس → کلاس → endpoint

| سرویس (`AppServices`) | کلاس Api | Endpointها | وضعیت |
| --- | --- | --- | --- |
| `auth` | `ApiAuthService` | `POST /auth/request-otp`, `POST /auth/verify-otp`, `GET /auth/me`, `POST /auth/logout` | کامل |
| `users` | `ApiUserService` | `GET /auth/me`, `PATCH /auth/me` | کامل |
| `avatars` | `ApiAvatarService` | `POST /users/me/avatar` (multipart), `DELETE /users/me/avatar` | کامل (بدون آواتار آماده — `listPresets` خالی) |
| `businesses` | `ApiBusinessService` | `GET /categories`, `GET /businesses[/featured\|/popular\|/nearby?lat&lng\|/:id\|/:id/services\|/:id/employees]`, snapshots | کامل — nearby بدون مختصات ⇒ `[]` |
| `availability` | `ApiAvailabilityService` | `GET /businesses/:id/availability`, `GET /businesses/:id/availability/range`, `GET /businesses/:id/slots` | کامل (نگاشت `window` تکی → آرایه) |
| `bookings` | `ApiBookingService` | `GET /bookings/mine`, `GET /bookings/:id`, `POST /bookings/validate`, `POST /bookings`, `POST /bookings/:id/cancel`, `POST /bookings/:id/reschedule` | کامل |
| `favorites` | `ApiFavoriteService` | `GET /favorites`, `GET /favorites/:id`, `POST /favorites/:id/toggle` | کامل |
| `owner` | `ApiOwnerService` | `GET /owner/businesses[/:id\|/:id/dashboard]` | کامل |
| `serviceManagement` | `ApiServiceManagementService` | CRUD `/owner/businesses/:id/services[/:sid\|/:sid/status]` | کامل |
| `employeeManagement` | `ApiEmployeeManagementService` | CRUD `/owner/businesses/:id/employees…` | کامل — دعوت در بک‌اند هست؛ UI دعوت هنوز نیست |
| `availabilityManagement` | `ApiAvailabilityManagementService` | `GET/PUT …/availability` (+ employees) | کامل |
| `payments` | `ApiPaymentService` | `POST /payments/zarinpal/request`, `POST /payments/:id/verify`, `GET /payments/:id` | کامل |
| `notifications` | `UnavailableNotificationService` (api) / Mock (mock) | — | api: خالی صادقانه؛ UI stub «فعال نشده» |
| `reviews` | `UnavailableReviewService` (api) / Mock (mock) | — | api: `[]`؛ صفحهٔ مصرف‌کننده ندارد |
| `chat` | `UnavailableChatService` (api) / Mock (mock) | — | api: `[]`؛ صفحهٔ مصرف‌کننده ندارد |

## آزمون یکپارچهٔ HTTP

`tests/integration/live-api.spec.ts` — در برابر Adonis+Postgres زنده (نه mock آداپتر). اگر سرور بالا نباشد، suite مربوطه skip می‌شود.
## پرداخت آنلاین (زرین‌پال) — وب و Capacitor

1. `booking/index.vue` با `paymentRequired` → `payments.initiate(..., { returnClient: web|native })`
2. باز شدن درگاه (`Browser` روی native / ناوبری وب)
3. زرین‌پال → **فقط** `GET /payments/zarinpal/callback` بک‌اند (Authority/Status ورودی بررسی‌اند)
4. بک‌اند verify می‌کند و به آدرس کلاینت با **فقط** `rid` opaque ریدایرکت می‌کند:
   - وب: `{FRONTEND_URL}/payments/return?rid=…`
   - native: `{APP_DEEP_LINK_BASE}/payments/return?rid=…` (مثلاً `vaqtino://…`)
5. صفحهٔ `/payments/return` با `getById`/`verify` وضعیت را از API می‌خواند — نه از Status درگاه
6. موفقیت → `/booking/success?id=<bookingId>` فقط وقتی `status === paid`

بازگشت تکراری: اگر پرداخت قبلاً settled باشد، `getById` کافی است و verify دوباره لازم نیست.

`MockPaymentService` عمداً پیاده‌سازی واقعی ندارد.

## آواتار — چرا آپلود جدا از `PATCH /auth/me`؟

بک‌اند مقدار `data:` را در `avatarUrl` رد می‌کند (`validateAvatarUrl`).
`ApiAvatarService.persist()` هر `data:` URL (پیش‌نمایش فایل محلی) را قبل از
هر چیز به `POST /users/me/avatar` آپلود می‌کند و آدرس واقعی را برمی‌گرداند؛
`ApiUserService.updateProfile` هیچ‌وقت `avatarUrl` خام را در بدنهٔ
`PATCH /auth/me` نمی‌فرستد. UI (`ProfileAvatarEditor`/`useProfileAvatar`)
بدون هیچ تغییری همان می‌ماند.

## تست

`npm run test` (vitest، بدون بک‌اند واقعی):

| فایل | چه‌چیزی را تضمین می‌کند |
| --- | --- |
| `tests/unit/api-http-error-map.spec.ts` | نگاشت status → `ServiceError` (۴۰۱/۴۰۳/۴۰۴/۴۰۹/۴۲۲/شبکه/سرور) |
| `tests/unit/create-booking-response.spec.ts` | تایپ `CreateBookingResponse.paymentRequired` اختیاری است و mock را نمی‌شکند |
| `tests/unit/payment-return.spec.ts` | استخراج `rid`، deep link، paid/failed/needs_refund/unauthorized/تکراری |
| `tests/unit/token-store-no-localstorage.spec.ts` | ممنوعیت localStorage + وجود secure storage |
