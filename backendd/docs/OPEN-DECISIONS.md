# تصمیم‌های باز محصول

فقط موارد واقعاً باز. تصمیم‌های قفل‌شده در `PRODUCT-DECISIONS.md` هستند.

| ID | سؤال | رفتار فعلی در کد |
| --- | --- | --- |
| O1 | سیاست لغو ۱۲۰ دقیقه‌ای سراسری بماند یا per-business اجباری شود؟ | فیلد `cancel_min_minutes_before_start` روی business nullable است؛ null ⇒ ۱۲۰ از `config/booking.ts`؛ override هر کسب‌وکار تست شده |
| O2 | nearby بدون مجوز لوکیشن چه لیستی برگرداند؟ | **بدون lat/lng معتبر ⇒ `[]`** (فاصله ساختگی حذف شد). با مختصات ⇒ Haversine. فرانت هنوز lat/lng نمی‌فرستد |
| O3 | جریان دعوت پرسنل | **پیاده:** مالک `POST .../employees/:eid/invites`؛ دعوت‌شونده پس از OTP `GET /employee-invites/mine` و `POST /employee-invites/:token/accept`. یک‌بارمصرف + انقضا. لینک مستقیم تلفن همچنان فقط با `EMPLOYEE_LINK_ENABLED=true` (پیش‌فرض خاموش). UI فرانت هنوز دکمهٔ دعوت ندارد |
| O4 | تأیید `pending_review` | **پیاده برای ادمین سیستم:** `GET/POST /admin/businesses…/review` + `admin_audit_events`. مالک ≠ ادمین. seed توسعه می‌تواند `active` بسازد |
| O5 | صفحه‌بندی اجباری برای `GET /bookings/mine`؟ | فعلاً آرایهٔ کامل مطابق قرارداد فعلی فرانت |
| O6 | آیا وضعیت پرداخت روی DTO نوبت به فرانت اعلام شود؟ | فیلد `paymentStatus` (شامل `needs_refund`) در پاسخ booking هست |
| O7 | محدودیت برش تصویر؟ | آپلود jpeg/png/webp تا ۲MB؛ **برش در UI نیست** ⇒ بک‌اند crop ندارد |

## کار آینده (خارج از محصول فعلی UI)

- اعلان / نظر / چت — فرانت در حالت api عمداً mock خالی نگه می‌دارد؛ endpoint نساز تا UI مصرف کند
- UI دعوت پرسنل و پنل ادمین در فرانت
- ارسال lat/lng از فرانت برای nearby
- تست زنده Kavenegar / Zarinpal / MinIO با credential واقعی

## نیاز فرانت (وضعیت فعلی)

| موضوع | وضعیت |
| --- | --- |
| `ApiPaymentService` + `/payments/return` | پیاده در `vaqtino` |
| `Api*Service`های auth/کشف/رزرو/پروفایل/favorites/مالک | پیاده |
| اعلان / نظر / چت | بدون endpoint بک‌اند |
| deep link Capacitor | `FRONTEND_URL` / `APP_DEEP_LINK_BASE` |
