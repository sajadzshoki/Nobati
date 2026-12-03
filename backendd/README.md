# وقتینو بک‌اند (vaqtino-back)

API واقعی پلتفرم رزرو **وقتینو** — AdonisJS 6 + TypeScript + Lucid + PostgreSQL + VineJS، با آداپترهای MinIO / کاوه‌نگار / زرین‌پال.

## وضعیت پیاده‌سازی (بر اساس کد + تست)

| حوزه | وضعیت واقعی |
| --- | --- |
| ۰–۴ زیرساخت / OTP / کشف / availability / رزرو | **آزموده‌شده** (unit + functional با PostgreSQL) |
| ۵ پرداخت زرین‌پال | **آزموده‌شده** — fake + درایور واقعی با timeout/retry؛ ایدمپوتنسی؛ `needs_refund` |
| ops استرداد (`needs_refund`) | **آزموده‌شده با fake gateway** — `/admin/payments/...`؛ وضعیت `refunded` فقط پس از تأیید درگاه |
| ۶ پروفایل / آواتار / favorites | **آزموده‌شده** — fake پیش‌فرض؛ MinIO واقعی با env؛ کلید ذخیره برای پاک‌سازی |
| ۷ پنل مالک | **آزموده‌شده** — CRUD سرویس/پرسنل/ساعات + ۴۰۳/۴۰۴ |
| دعوت امن پرسنل | **آزموده‌شده** — invite یک‌بارمصرف/منقضی‌شونده؛ لینک تلفن مستقیم همچنان غیرفعال |
| بررسی ادمین `pending_review` | **آزموده‌شده** — `/admin/businesses` + audit؛ نقش جدا از مالک |
| nearby | **آزموده‌شده** — بدون lat/lng ⇒ `[]`؛ با مختصات ⇒ Haversine |
| سیاست لغو | **آزموده‌شده** — پیش‌فرض ۱۲۰ دقیقه؛ override هر کسب‌وکار |
| ۸ background jobs | **پیاده** — `node ace jobs:process` (expire hold) |
| اعلان / چت / نظر | **عمداً پیاده نشده** — فرانت مصرف نمی‌کند |
| تست زنده درگاه/SMS/MinIO | **اجرانشده** بدون credential |

اسناد: [`BACKEND-DESIGN.md`](docs/BACKEND-DESIGN.md) · [`PRODUCT-DECISIONS.md`](docs/PRODUCT-DECISIONS.md) · [`API-IMPLEMENTATION.md`](docs/API-IMPLEMENTATION.md) · [`OPEN-DECISIONS.md`](docs/OPEN-DECISIONS.md)

فرانت متصل: مخزن `vaqtino` با `NUXT_PUBLIC_API_MODE=api` و [`docs/API-CLIENT.md`](../vaqtino/docs/API-CLIENT.md).

## شروع

```bash
cp .env.example .env
node ace generate:key
# DB_PASSWORD را برای PostgreSQL محلی تنظیم کنید
# توسعه با Docker:
#   docker run -d --name vaqtino-pg -e POSTGRES_PASSWORD=vaqtino -p 5433:5432 postgres:16-alpine
# سپس DB_PORT=5433 و DB_PASSWORD=vaqtino
# SMS_DRIVER=fake · ZARINPAL_DRIVER=fake · MINIO_DRIVER=fake
# FRONTEND_URL=http://localhost:3000 تا callback زرین‌پال به UI برگردد
# SYSTEM_ADMIN_PHONES=0912… برای bootstrap مدیر سیستم (یا flag در seed)
npm install
node ace migration:run
node ace db:seed
npm run dev
```

Health: `GET http://127.0.0.1:3333/health`

## اسکریپت‌ها

| دستور | کار |
| --- | --- |
| `npm run dev` | سرور توسعه |
| `npm run build` / `npm start` | بیلد و اجرا |
| `npm run typecheck` | TypeScript |
| `npm test` | Japa (unit + functional) |
| `npm run lint` | ESLint |
| `npm run check` | typecheck + test |
| `node ace migration:run` | migrate |
| `node ace migration:rollback` | rollback آخرین batch |
| `node ace db:seed` | seed توسعه |
| `node ace jobs:process` | انقضای hold و jobهای سررسید |

## اصول

1. قیمت فقط سرور؛ `price` کلاینت ⇒ `PRICE_CHANGED`
2. `booking.status` ≠ `payment.status`
3. OTP هش‌شده؛ هرگز در response/log پروداکشن
4. کلیدهای بیرونی فقط env
5. capabilities مشتق از مالکیت/عضویت؛ مدیر سیستم ≠ مالک کسب‌وکار
6. رزرو هم‌زمان با `pg_advisory_xact_lock` + شمارش ظرفیت
7. نام/قیمت خدمت و نام پرسنل در نوبت snapshot می‌شوند
8. پول واقعی گرفته‌شده بدون تأیید نوبت ⇒ `needs_refund`؛ استرداد «انجام‌شده» فقط پس از تأیید درگاه

## محدودیت محیطی

- بدون PostgreSQL در دسترس، تست‌های functional با `.skip` **اجرانشده** اعلام می‌شوند (نه موفق جعلی).
- درایور واقعی زرین‌پال / MinIO / کاوه‌نگار فقط با credential فعال می‌شود؛ تست‌های قرارداد با mock شبکه هستند؛ تست زنده بدون credential اجرا نشده است.
- بدون `FRONTEND_URL`، callback زرین‌پال JSON برمی‌گرداند (مناسب تست API؛ برای UX وب/اپ آدرس فرانت را بگذارید).
- فرانت فعلاً به `GET /businesses/nearby` مختصات نمی‌فرستد ⇒ پاسخ صادقانه `[]` تا وقتی lat/lng اضافه شود.
