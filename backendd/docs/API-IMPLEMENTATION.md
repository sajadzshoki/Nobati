# پیاده‌سازی API وقتینو

مرجع رفتار UI: فرانت `docs/API-CONTRACT.md` + کد `app/services`.  
خطای استاندارد:

```json
{ "error": { "code": "CODE", "message": "پیام فارسی", "field": null } }
```

احراز هویت: `Authorization: Bearer <token>` (حالت dual برای cookie بعداً قابل‌فعال‌سازی است).

> «انجام‌شده» فقط وقتی نوشته می‌شود که endpoint + منطق دامنه + دست‌کم یک آزمون معنادار حاضر باشد.

## سلامت

| Method | Path | Auth | وضعیت |
| --- | --- | --- | --- |
| GET | `/health` | — | انجام‌شده |

## Auth / پروفایل

| Method | Path | Body / نکات | وضعیت |
| --- | --- | --- | --- |
| POST | `/auth/request-otp` | `{ phone }` → `{ requestId, expiresIn }` — **بدون OTP** | انجام‌شده |
| POST | `/auth/verify-otp` | `{ phone, code, requestId }` → `AuthSession` | انجام‌شده |
| GET | `/auth/me` | نشست + capabilities مشتق | انجام‌شده |
| PATCH | `/auth/me` | `{ firstName?, lastName?, avatarUrl? }` → `{ user, avatarPersisted }` | انجام‌شده |
| POST | `/auth/logout` | 204 | انجام‌شده |
| POST | `/users/me/avatar` | multipart `avatar` → `{ url, persisted: true }` | انجام‌شده (fake یا MinIO) |
| DELETE | `/users/me/avatar` | حذف آواتار + پاک‌سازی object | انجام‌شده |
| GET | `/media/*` | سرو بایت‌های fake storage (dev/test) | انجام‌شده |

## کشف

| Method | Path | وضعیت |
| --- | --- | --- |
| GET | `/categories` | انجام‌شده |
| GET | `/businesses` · `/featured` · `/popular` | فقط `active` |
| GET | `/businesses/nearby?lat=&lng=` | بدون مختصات معتبر ⇒ `[]`؛ با مختصات ⇒ Haversine |
| GET | `/businesses/:id` | فقط `active` در کشف عمومی |
| GET | `/businesses/:id/services` · `/employees` | فقط اگر کسب‌وکار `active` |
| GET | `/businesses/:id/availability` · `/availability/range` · `/slots` | انجام‌شده |
| GET | `/services/:id/history-snapshot` · `/employees/:id/history-snapshot` | انجام‌شده |

## نوبت‌ها (auth)

| Method | Path | نکات | وضعیت |
| --- | --- | --- | --- |
| GET | `/bookings/mine?scope=` | upcoming \| past | انجام‌شده |
| GET | `/bookings/:id` | نوبت بیگانه ⇒ `null` | انجام‌شده |
| POST | `/bookings/validate` | errors/warnings؛ قیمت سرور | انجام‌شده |
| POST | `/bookings` | قیمت سرور؛ hold ۱۵ دقیقه اگر online | انجام‌شده + تست رقابت |
| POST | `/bookings/:id/cancel` | سیاست ≥۱۲۰ دقیقه (یا override کسب‌وکار)؛ لغو paid ⇒ `needs_refund` | انجام‌شده + تست |
| POST | `/bookings/:id/reschedule` | همان id | انجام‌شده |

کدهای مهم: `SLOT_UNAVAILABLE`, `PRICE_CHANGED`, `POLICY_VIOLATION`.

## پرداخت

| Method | Path | وضعیت |
| --- | --- | --- |
| POST | `/payments/zarinpal/request` `{ bookingId, idempotencyKey, returnClient? }` | انجام‌شده (fake + درایور واقعی + timeout/retry) |
| GET | `/payments/zarinpal/callback?Authority=&Status=` | ورودی بررسی؛ نتیجه از verify سرور؛ ریدایرکت با فقط `rid` به وب (`FRONTEND_URL`) یا اپ (`APP_DEEP_LINK_BASE`) |
| POST | `/payments/:id/verify` | انجام‌شده + تست ایدمپوتنسی، انقضای hold، `needs_refund` |
| GET | `/payments/:id` | انجام‌شده — `status` شامل `needs_refund` / `refunded` |

مبلغ فقط از booking (Toman × ۱۰ = Rial سمت سرور؛ هیچ‌وقت از کلاینت اعتماد نمی‌شود)؛ callback/verify با `payment_events.idempotency_key` یکتا.

### `needs_refund` — پول گرفته شده ولی نوبت قابل‌تأیید نیست

اگر `gateway.verifyPayment` موفقیت را تأیید کند (پول واقعاً از کاربر کسر شده) اما در همان لحظه نوبت دیگر قابل تأیید نباشد (hold منقضی شده، نوبت لغو شده، یا دیگر `pending` نیست)، پرداخت **هرگز** به‌صورت خاموش `expired`/`failed` علامت نمی‌خورد. به‌جایش:

- `payment.status = 'needs_refund'`
- `booking.paymentStatus = 'needs_refund'` (enum مهاجرت `0020`)
- metadata + `PaymentEvent` با `captured_unconfirmable`
- لغو مشتری روی نوبت paid نیز پرداخت را به `needs_refund` می‌برد

### ops استرداد (فقط مدیر سیستم)

| Method | Path | نکات |
| --- | --- | --- |
| GET | `/admin/payments/needs-refund` | لیست + تاریخچهٔ actions |
| GET | `/admin/payments/:id` | جزئیات ops |
| POST | `/admin/payments/:id/refund` | فراخوانی `gateway.refundPayment`؛ **فقط اگر درگاه ok باشد** ⇒ `refunded` |
| POST | `/admin/payments/:id/notes` | یادداشت بدون تغییر وضعیت |
| GET | `/admin/audit` | audit trail |

هیچ استردادی بدون تأیید درگاه به‌عنوان `refunded` ثبت نمی‌شود. شکست درگاه ⇒ `gateway_failure` + وضعیت همان `needs_refund`.

### درایورهای واقعی

- **Zarinpal**: REST v4 request/verify/refund؛ timeout ۱۵s + یک retry شبکه (`fetchJson`). تست قرارداد با mock `fetch` در `tests/unit/zarinpal_gateway.spec.ts` و `drivers_contract.spec.ts`. تست زنده بدون merchant id **اجرانشده**.
- **Kavenegar**: HTTP واقعی (`verify/lookup` یا `sms/send`) با timeout/retry؛ `KAVENEGAR_TEMPLATE` اختیاری. تست قرارداد mock؛ زنده **اجرانشده**.
- **MinIO**: پکیج `minio`؛ `avatar_storage_key` + `keyFromPublicUrl` برای پاک‌سازی. زنده **اجرانشده**.

## Favorites (auth)

| Method | Path | وضعیت |
| --- | --- | --- |
| GET | `/favorites` | انجام‌شده |
| GET | `/favorites/:businessId` | boolean ذخیره‌بودن |
| POST | `/favorites/:businessId` | افزودن ایدمپوتنت |
| DELETE | `/favorites/:businessId` | حذف ایدمپوتنت |
| POST | `/favorites/:businessId/toggle` | راحتی؛ قرارداد فرانت toggle را دارد |

## Owner (auth — مالکیت سروری)

| Method | Path | وضعیت |
| --- | --- | --- |
| GET | `/owner/businesses` | انجام‌شده |
| POST | `/owner/businesses` | همیشه `pending_review` تا ادمین تأیید کند |
| GET | `/owner/businesses/:id` | ۴۰۴ ناموجود / ۴۰۳ غیرمالک |
| GET | `/owner/businesses/:id/dashboard` | انجام‌شده |
| CRUD | `/owner/businesses/:id/services` | انجام‌شده |
| CRUD | `/owner/businesses/:id/employees` | انجام‌شده |
| PUT | `.../employees/:eid/services` | جایگزینی کامل |
| POST | `.../employees/:eid/invites` | دعوت امن (token یک‌بارمصرف، منقضی) |
| GET | `.../employees/:eid/invites` | لیست دعوت‌ها |
| DELETE | `.../employees/:eid/invites/:id` | ابطال دعوت باز |
| POST | `.../employees/:eid/link` | **legacy** — فقط با `EMPLOYEE_LINK_ENABLED=true` |
| DELETE | `.../employees/:eid/link` | قطع اتصال |
| GET/PUT | `.../availability` | برنامهٔ هفته کسب‌وکار |
| GET/PUT/DELETE | `.../availability/employees/:eid[/override]` | برنامهٔ پرسنل |

## دعوت پرسنل (auth — دعوت‌شونده)

| Method | Path | وضعیت |
| --- | --- | --- |
| GET | `/employee-invites/mine` | دعوت‌های باز برای شمارهٔ کاربر |
| POST | `/employee-invites/:token/accept` | پذیرش یک‌بارمصرف؛ شماره باید مطابقت داشته باشد |

## مدیر سیستم (auth + `is_system_admin` یا `SYSTEM_ADMIN_PHONES`)

| Method | Path | وضعیت |
| --- | --- | --- |
| GET | `/admin/businesses?status=` | پیش‌فرض `pending_review` |
| POST | `/admin/businesses/:id/review` | `{ decision: approve\|reject, note? }` + audit |
| … | payments / audit | جدول ops بالا |

## اختلاف‌های شناخته‌شده با فرانت

| موضوع | سازگاری |
| --- | --- |
| `CreateBookingRequest.price` | سرور قیمت را از service می‌خواند؛ اختلاف ⇒ `PRICE_CHANGED` |
| `devCode` | هرگز برنمی‌گردد |
| `paymentStatus` روی booking | اختیاری در ApiBooking؛ شامل `needs_refund` |
| nearby بدون lat/lng از فرانت | بک‌اند `[]` برمی‌گرداند تا فرانت مختصات بفرستد |
| دعوت پرسنل / پنل ادمین | endpoint بک‌اند هست؛ UI فرانت هنوز ندارد |
| اعلان / نظر / چت | عمداً بدون endpoint |

## آداپترهای تست

- `SMS_DRIVER=fake` / `FakeSmsProvider`
- `ZARINPAL_DRIVER=fake` / `FakeZarinpalGateway` (+ `refundPayment`)
- `MINIO_DRIVER=fake` / in-memory + `GET /media/*`
- job: `node ace jobs:process`

## آزمون‌های حساس

- `tests/functional/booking_payment.spec.ts` — ظرفیت، hold، callback/verify، needs_refund تشخیصی
- `tests/functional/admin_invites_nearby.spec.ts` — nearby، pending_review، ادمین، دعوت، سیاست لغو، استرداد فقط پس از gateway ok
- `tests/unit/drivers_contract.spec.ts` — geo، Kavenegar/Zarinpal mock، keyFromPublicUrl
- `tests/unit/zarinpal_gateway.spec.ts` — مبلغ Rial + کدهای موفقیت
