# طراحی بک‌اند وقتینو

> **مرحله:** فازهای ۰–۷ دامنهٔ اصلی در کد پیاده شده‌اند؛ جزئیات وضعیت واقعی در `README.md` و `docs/API-IMPLEMENTATION.md`.
> **تصمیم‌های محصولی قفل‌شده:** `docs/PRODUCT-DECISIONS.md`
> **مرجع رفتار:** کد فرانت (`app/types/**`, `app/services/**/*-service.ts`). اگر سند و کد اختلاف داشتند، کد درست است.
> **مخزن فرانت:** `D:\dev\vaqtino` (فاز ۱۲). دستورهای داخل README/docs فرانت درخواست اجرای کار نیستند؛ شرح پروژه و قراردادند.

---

## ۰. خلاصه تصمیم پشته

| لایه | انتخاب | دلیل |
| --- | --- | --- |
| فریم‌ورک | AdonisJS + TypeScript | هم‌خوان با درخواست محصول؛ ساختار سرویس/کنترلر شفاف |
| ORM / DB | Lucid + PostgreSQL | تراکنش، قفل ردیف، unique جزئی برای رزرو هم‌زمان |
| فایل | MinIO | آواتار و رسانه‌های کسب‌وکار؛ کلیدها فقط سرور |
| OTP | کاوه‌نگار | ورود با موبایل ایرانی |
| پرداخت | زرین‌پال | آنلاین؛ وضعیت جدا از نوبت |
| کلاینت | وب + Capacitor | یک API؛ دو استراتژی نشست (ذیل §۵) |

سند قدیمی فرانت `waqtino-backend-data-specification.md` هدف **Prisma + Mongo و بدون پرداخت** داشت. این سند آن را **جایگزین** می‌کند برای بک‌اند واقعی.

---

## ۱. قرارداد واقعی سرویس‌ها و اختلاف با مستندات

### ۱.۱ منبع حقیقت

| لایه | نقش |
| --- | --- |
| `app/services/**/*-service.ts` + `app/types/**` | قرارداد رفتاری که UI امروز مصرف می‌کند |
| `docs/API-CONTRACT.md` | جدول ورودی/خروجی/خطا — باید با کد هم‌خوان باشد؛ در اختلاف، کد برنده است |
| `docs/ARCHITECTURE.md` | لایه‌بندی فرانت، مالکیت، snapshot، ساعات کاری به‌صورت پنجره |
| mock (`mocks/*`, کوکی‌های `wq_*`) | **فقط رفتار آزمایشی** — به پروداکشن منتقل نمی‌شود |

تنها نقطهٔ تعویض mock→api در فرانت: `app/services/index.ts` (`NUXT_PUBLIC_API_MODE`).

### ۱.۲ دامنهٔ قراردادهای فعال (۱۴ سرویس)

| سرویس | متدهای قرارداد | مصرف UI امروز |
| --- | --- | --- |
| `auth` | requestOtp, verifyOtp, getCurrentSession, logout, clearLocalSession, replaceSessionUser | لاگین کامل |
| `users` | getProfile, updateProfile | پروفایل |
| `businesses` | list, getById, categories, featured/popular/nearby, listServices, listEmployees, get*ForHistory | کشف + جزئیات + رزرو |
| `availability` | getDayAvailability, getDateAvailability, getSlots | گام تاریخ/ساعت + جابه‌جایی |
| `bookings` | listMine, getById, validateDraft, create, cancel, reschedule (+ resetLocalChanges فقط dev) | جریان رزرو کامل |
| `favorites` | listMine, toggle, isSaved | نشان‌شده‌ها |
| `avatars` | listPresets, previewFile, persist, displayUrl | ویرایش پروفایل |
| `owner` | listOwnedBusinesses, getOwnedBusiness, getDashboard | فضای کاری مدیر |
| `serviceManagement` | list/get/create/update/setStatus/remove | CRUD سرویس |
| `employeeManagement` | list/get/create/update/setStatus/assignServices/remove | CRUD پرسنل |
| `availabilityManagement` | get/save business + employee + reset override | ساعات کاری |
| `notifications` / `reviews` / `chat` | فقط خواندن در قرارداد | **صفحه مصرف‌کننده ندارد** — فاز بعدی؛ endpoint نسازید مگر تصمیم محصول |

### ۱.۳ اختلاف‌ها و بدهی‌های قرارداد (کد vs سند vs نیاز بک‌اند)

| # | موضوع | وضعیت امروز (کد/mock) | انتظار بک‌اند واقعی |
| --- | --- | --- | --- |
| A | مبلغ رزرو | `CreateBookingRequest.price` از کلاینت؛ mock همان را ذخیره می‌کند؛ فقط اگر فرق داشت `PRICE_CHANGED` | **سرور قیمت را از `services.price` می‌خواند و می‌نویسد**؛ فیلد `price` در درخواست یا نادیده گرفته می‌شود یا فقط برای تشخیص تغییر است |
| B | پرداخت | هیچ موجودیت/`BookingPayment*` نیست؛ موفقیت = ساخت نوبت | موجودیت `payments` جدا؛ `booking.status` ≠ `payment.status` |
| C | نشست | کوکی خوانا `wq_session` + `accessToken` جعلی که UI نمی‌خواند | توکن واقعی؛ استراتژی وب/موبایل (§۵) |
| D | OTP | `devCode` + کد ثابت | کاوه‌نگار؛ هرگز کد به کلاینت |
| E | ماندگاری | کوکی delta سرویس/پرسنل/ساعت/نوبت | فقط PostgreSQL |
| F | `resetLocalChanges` | روی ۴ سرویس | از قرارداد تولید حذف؛ فقط ابزار فرانتِ mock |
| G | صفحه‌بندی | فقط `businesses.list`؛ بقیه آرایهٔ بی‌کران | برای `listMine`/favorites/notifications به `Paginated` یا cursor (§۷ محصول) |
| H | مالکیت نوبت | نوبت دیگری → `null` (نه ۴۰۳) | همان رفتار برای مشتری؛ لایهٔ Api ترجمه کند |
| I | مالکیت کسب‌وکار | وجود → ۴۰۴؛ وجود ولی غیرمالک → ۴۰۳ | ترتیب همان: ۴۰۴ قبل از ۴۰۳ برای id ناموجود؛ برای id موجودِ غیرمالک ۴۰۳ |
| J | رزرو بدون پرسنل | `employeeId` اختیاری/`null`؛ اشغال فقط با نوبت‌های بدون پرسنل | مدل ظرفیت صریح (§۳) — امروز ساده‌سازی mock است |
| K | قابلیت‌ها | روی `AppUser.capabilities` در seed | **مشتق از مالکیت/عضویت** هنگام `GET /auth/me`؛ ذخیرهٔ تکراری ممنوع |
| L | خطای خواندن vs نوشتن | throw `ServiceError` / union `{success:false}` | HTTP استاندارد؛ ترجمه فقط در `Api*Service` |
| M | سیاست لغو | عدد ثابت در `booking-policy.ts` | سرور enforce؛ منبع per-business تصمیم محصول |
| N | هدف DB در سند قدیمی | Mongo + Prisma | **PostgreSQL + Lucid** |
| O | ساخت کسب‌وکار / اتصال حساب پرسنل | UI ندارد | شکاف محصول (§۳) — قرارداد جدید لازم است |
| P | اعلان/چت/نظر | قرارداد رزرو شده | تا مصرف UI ساخته نشود، پیاده‌سازی کامل نکنید |

### ۱.۴ آنچه عمداً به بک‌اند نمی‌آید

- `NUXT_PUBLIC_MOCK_OTP_CODE`, `devCode`, شماره‌های سناریوی mock
- کوکی‌های `wq_session` / `wq_mode` / `wq_business_*` / `wq_user_data` به‌عنوان منبع حقیقت
- `delay()` تصادفی، `useMockFlags`, force-empty/error
- seed mutate و گورِ کوکی (جایگزین: snapshot روی `bookings` + آرشیو اختیاری)
- کلید زرین‌پال / کاوه‌نگار / MinIO در `runtimeConfig.public`

---

## ۲. مدل داده، روابط، دسترسی، معماری

### ۲.۱ معماری لایهٔ بک‌اند

```
HTTP (controllers / validators)
        ↓
Domain services (BookingService, AvailabilityEngine, PaymentService, …)
        ↓
Lucid models + DB transactions / advisory or row locks
        ↓
Adapters: Kavenegar | Zarinpal | MinIO | (optional queue)
```

- کنترلر نازک؛ اعتبارسنجی با Vine؛ منطق دامنه در سرویس‌ها.
- یک موتور دسترس‌پذیری مشترک برای `GET availability*` و `validate/create/reschedule`.
- کلیدهای بیرونی فقط در env سرور؛ آداپترها پشت interface قابل‌mock در تست.

### ۲.۲ موجودیت‌های پایدار (PostgreSQL)

```
users
otp_challenges
auth_access_tokens          -- Adonis auth tokens (یا جدول معادل)
businesses
business_categories         -- مرجع
services
employees
employee_services           -- join صریح (منبع رابطه؛ نه دو آرایهٔ موازی)
availability_schedules      -- یک ردیف هفته برای business؛ یک ردیف اختیاری per employee
bookings
payments                    -- جدا از bookings
payment_events              -- لاگ ایدمپوتنت callback/verify
favorites
media_objects               -- کلید MinIO + مالک
audit_logs                  -- اختیاری فازهای بعد
```

**ذخیره نمی‌شود به‌صورت اسلات:** اسلات‌ها همیشه مشتق از  
`پنجرهٔ کاری ∩ برنامهٔ نفر + مدت سرویس + نوبت‌های زنده + ظرفیت`.

### ۲.۳ روابط کلیدی

| از | به | کاردینالیتی | یادداشت |
| --- | --- | --- | --- |
| User | Business | 1 : N به‌عنوان owner | `businesses.owner_user_id` |
| Business | Service | 1 : N | status lifecycle |
| Business | Employee | 1 : N | `user_id` اختیاری (لینک حساب) |
| Employee | Service | N : M | جدول `employee_services`؛ `BookableService.employeeIds` مشتق |
| Business | AvailabilitySchedule | 1 : 1 | `employee_id IS NULL` |
| Employee | AvailabilitySchedule | 0 : 1 | نبود = inherit از کسب‌وکار |
| User | Booking | 1 : N به‌عنوان customer | |
| Booking | Payment | 1 : 0..N | معمولاً یک پرداخت موفق؛ تلاش‌های ناموفق جدا |
| User | Favorite | N : M با Business | unique `(user_id, business_id)` |

Capabilities در پاسخ API:

```ts
// مشتق، نه ستون JSON تکراری
owner     ← businesses where owner_user_id = me
employee  ← employees where user_id = me
customer  ← همیشه برای کاربر احرازشده (محصول فعلی)
```

### ۲.۴ فیلدهای حیاتی Booking / Payment

**Booking** (وضعیت نوبت — چرخهٔ خدمت):

| فیلد | معنی |
| --- | --- |
| `status` | `pending \| confirmed \| completed \| cancelled \| no_show` |
| `price` | تومان صحیح؛ **اسنپ‌شات سرور در لحظهٔ قطعی‌شدن مبلغ** |
| `service_snapshot` | `{ name, durationMinutes }` JSON |
| `employee_snapshot` | `{ name } \| null` |
| `employee_id` | nullable = بدون انتخاب پرسنل |
| `start` / `end` | timestamptz |
| `cancelled_by` / `cancel_reason` | |
| `hold_expires_at` | اگر نوبت در انتظار پرداخت اسلات را نگه می‌دارد |

**Payment** (وضعیت پول — جدا):

| فیلد | معنی |
| --- | --- |
| `status` | `initiated \| redirecting \| paid \| failed \| cancelled \| refunded` |
| `amount` | باید = `booking.price` در پرداخت موفق |
| `provider` | `zarinpal` |
| `authority` | یکتا |
| `ref_id` | پس از verify |
| `idempotency_key` | کلید کلاینت یا سرور برای شروع پرداخت |
| `raw_callback` / events | برای replay ایمن |

قانون: تغییر `payment.status` به‌تنهایی `booking.status` را عوض نمی‌کند مگر در transitionهای تعریف‌شده (مثلاً `paid` → تأیید نوبت، طبق تصمیم محصول §۷).

### ۲.۵ ماتریس دسترسی

| عمل | شرط |
| --- | --- |
| کشف کسب‌وکار / سرویس فعال / پرسنل قابل‌رزرو | عمومی یا auth؛ فیلتر status در سرور |
| CRUD نوبت خود | `bookings.customer_id = auth.id`؛ بیگانه → null/404 بدون لو وجود |
| Owner dashboard / services / employees / schedule | `businesses.owner_user_id = auth.id`؛ غیرمالک → 403؛ ناموجود → 404 |
| Employee mode | فعلاً UI نیست؛ تا لینک حساب + محصول، endpoint ننویسید |
| پرداخت شروع/verify | فقط صاحب نوبت؛ callback زرین‌پال با اعتبارسنجی امضا/authority |
| آپلود | فقط مالک پروفایل یا مالک کسب‌وکار برای رسانهٔ همان business |

گارد مسیر فرانت UX است؛ **هر درخواست دوباره authorize می‌شود**.

### ۲.۶ ایندکس و ایمنی هم‌زمانی رزرو

حداقل ایندکس‌ها:

- `users(phone)` unique  
- `businesses(slug)` unique؛ `(owner_user_id, status)`  
- `services(business_id, status)`  
- `employees(business_id, status)`؛ `(user_id)` partial where not null  
- `employee_services(business_id, service_id, employee_id)` unique  
- `availability_schedules(business_id, employee_id)` unique (NULLS NOT DISTINCT در PG15+)  
- `bookings(customer_id, start)`؛ `(business_id, start, status)`؛ `(business_id, employee_id, start)`  
- `payments(authority)` unique؛ `(idempotency_key)` unique  

**قفل اشغال (پیشنهاد فنی پیش‌فرض):**

1. تراکنش `SERIALIZABLE` یا `REPEATABLE READ` + `SELECT … FOR UPDATE` روی نوبت‌های زندهٔ همان `(business_id, employee_key, day)`.
2. یا جدول `slot_locks(business_id, resource_key, start_at, end_at, booking_id)` با exclusion constraint:

```sql
-- مفهومی؛ resource_key = employee_id یا 'business:' || capacity_unit
EXCLUDE USING gist (
  business_id WITH =,
  resource_key WITH =,
  tstzrange(start_at, end_at) WITH &&
) WHERE (released_at IS NULL)
```

3. `pending` پرداخت‌نشده با `hold_expires_at` اسلات را نگه می‌دارد؛ job آزادسازی منقضی‌ها ایدمپوتنت است.

Overlap: `a.start < b.end AND b.start < a.end` (همان mock).

---

## ۳. شکاف‌های مشخص‌شده

### ۳.۱ پرداخت (زرین‌پال)

| شکاف | توضیح |
| --- | --- |
| مدل | فرانت پرداخت ندارد؛ فقط `Booking` می‌سازد و به `/booking/success` می‌رود |
| طراحی لازم | `POST /bookings` → نوبت `pending` + hold؛ سپس `POST /payments/zarinpal/initiate` → redirect؛ callback/verify ایدمپوتنت؛ UI جدید یا گام میانی در فرانت |
| جداسازی وضعیت | `booking.status` خدمت؛ `payment.status` پول |
| مبلغ | فقط سرور از سرویس؛ کلاینت مبلغ را «پیشنهاد» می‌کند حداکثر برای UX تغییر قیمت |
| ایدمپوتنسی | تکرار callback با همان `authority` یک بار اثر بگذارد؛ `payment_events` append-only |
| شکست/انصراف | نوبت در hold آزاد یا `cancelled` طبق محصول؛ اسلات آزاد |

### ۳.۲ رزرو بدون انتخاب پرسنل

| امروز (mock) | مشکل | جهت طراحی |
| --- | --- | --- |
| `employeeId` خالی مجاز است | `bookingsOfDay` فقط با نوبت‌های *بدون* پرسنل تداخل می‌گیرد؛ نوبت‌های پرسنل‌دار را نمی‌بیند | تعریف صریح «منبع ظرفیت» |

گزینه‌ها (تصمیم محصول §۷):

1. **هر نفر یک ظرفیت** + رزرو بدون پرسنل یعنی «هرکس آزاد» → سرور یک نفر آزاد را assign می‌کند یا تا assign، یک واحد از استخر مشترک کم می‌کند.  
2. **ظرفیت کسب‌وکار = N صندلی** مستقل از نفر؛ پرسنل فقط برچسب است.  
3. **بدون پرسنل ممنوع** اگر حداقل یک پرسنل فعال برای سرویس وجود دارد (UI امروز این را اجباری نمی‌کند وقتی لیست خالی است).

تا تصمیم، موتور سرور باید یک سیاست را پیاده و در قرارداد `validateDraft` منعکس کند؛ ساده‌سازی mock را کپی نکنید.

### ۳.۳ ظرفیت پذیرش

| امروز | نیاز |
| --- | --- |
| ظرفیت ضمنی ۱ برای هر `employeeId` یا سطل «بدون پرسنل» | `businesses.concurrent_capacity` (پیش‌فرض ۱) و/یا ظرفیت per-service؛ buffer بین نوبت‌ها؛ min lead time |

عمداً در فاز ۱۱ فرانت ساخته نشده (`ARCHITECTURE` §۱۴). بک‌اند باید فیلد و قانون را داشته باشد وگرنه double-booking واقعی رخ می‌دهد.

### ۳.۴ اتصال حساب کارمند

| امروز | نیاز |
| --- | --- |
| `Employee.userId?` + `linkedAccount{state,accountActive}` فقط خواندنی؛ بدون invite | جریان امن: دعوت با OTP روی شماره، یا تأیید مالک حساب؛ متدهای جدا `link` / `unlink` (نه داخل `EmployeeInput`) |
| حذف با حساب لینک‌شده | سیاست `blockWhenAccountLinked` در config فرانت هست ولی mock سخت نمی‌گیرد — سرور باید صریح باشد |
| حالت `/employee*` | placeholder — پس از لینک، اسکوپ «نوبت‌های من به‌عنوان پرسنل» |

### ۳.۵ ساخت کسب‌وکار

| امروز | نیاز |
| --- | --- |
| فقط seed؛ owner از قبل `ownerUserId` دارد؛ UI ساخت/ویرایش پروفایل کسب‌وکار ندارد (`/info` فقط‌خواندنی) | `POST /owner/businesses` (و احتمالاً وضعیت `pending_review`)؛ آپلود لوگو/کاور به MinIO؛ اسلاگ یکتا |
| بدون این | فقط seed دستی/ادمین برای go-live |

---

## ۴. نشست وب و موبایل (امنیت توکن)

| کلاینت | پیشنهاد | ذخیره |
| --- | --- | --- |
| وب (مرورگر) | Cookie جلسه `HttpOnly` + `Secure` + `SameSite=Lax` (یا Strict اگر همان‌سایت) + CSRF برای state-changing | مرورگر؛ JS توکن نمی‌خواند |
| Capacitor (Android/iOS) | `Authorization: Bearer <access>` (+ اختیاری refresh) | **Secure Storage** بومی (Keychain / Keystore) از طریق پلاگین؛ نه `localStorage` |
| مشترک | refresh چرخشی؛ logout سمت سرور token را باطل می‌کند؛ TTL کوتاه access | فرانت `accessToken` را در state دامنه نشان نمی‌دهد |

`AuthSession.accessToken` در تایپ فرانت می‌ماند برای سازگاری؛ در حالت cookie، `ApiAuthService` می‌تواند رشتهٔ خالی/placeholder بدهد چون UI نمی‌خواندش.

CORS: فقط originهای وب؛ اپ موبایل Bearer است نه cookie cross-site.

---

## ۵. برنامهٔ پیاده‌سازی مرحله‌ای

هر فاز: معیار پذیرش + تست ضروری. فرانت تا فاز اتصال، mock می‌ماند.

### فاز ۰ — اسکلت مخزن ✅

**کار:** AdonisJS 6 API kit، Lucid، PostgreSQL، access tokens، env یکپارچه‌ها، `GET /health`، `config/booking.ts` برای ثابت‌های محصول.

**پذیرش:** `npm run dev` بالا می‌آید؛ `GET /health` → 200 با `{ status, service, timestamp }`؛ migrationهای users/access_tokens؛ بدون secret در repo.

**تست:** `tests/functional/health.spec.ts`؛ `npm run check`.

---

### فاز ۱ — هویت و OTP (کاوه‌نگار)

**کار:** `users`, `otp_challenges`؛ `POST /auth/request-otp`, `verify-otp`, `logout`, `GET /auth/me`؛ rate limit؛ نرمال‌سازی `09…`.

**پذیرش:** بدون `devCode` در پاسخ؛ OTP هش‌شده؛ محدودیت تلاش → 429؛ اولین verify کاربر می‌سازد (اگر محصول تأیید کند)؛ `capabilities` مشتق درست.

**تست:** واحد نرمال تلفن؛ integration OTP اشتباه/منقضی/تکرار؛ auth me بدون توکن → 401.

---

### فاز ۲ — کشف فقط‌خواندنی + موتور availability

**کار:** categories, businesses, services, employees (seed)؛ `GET`های کشف؛ موتور پنجره→اسلات؛ batch range ۱۴ روزه.

**پذیرش:** parity وضعیت روز با mock روی fixture مشترک (`available|fully-booked|closed|not-configured|past|unavailable`)؛ فقط سرویس/پرسنل active در نمای مشتری؛ بدون phone/userId روی `BookableEmployee`.

**تست:** **golden slot engine** روی seed هفته؛ authorization فیلتر active.

---

### فاز ۳ — نوبت بدون پرداخت آنلاین (hold ساده)

**کار:** validate/create/cancel/reschedule؛ snapshot؛ قیمت سرور؛ قفل DB؛ سیاست لغو ۱۲۰ دقیقه (یا per-business اگر تصمیم گرفته شد).

**پذیرش:** رقابت دو درخواست هم‌زمان روی یک اسلات → فقط یکی موفق + `SLOT_UNAVAILABLE`؛ reschedule درجا (همان id)؛ نوبت بیگانه null؛ مبلغ = قیمت سرویس نه body کلاینت.

**تست:** race دو create موازی؛ overlap لبه‌ای؛ cancel مرز ۱۲۰ دقیقه؛ PRICE_CHANGED؛ DURATION_MISMATCH.

---

### فاز ۴ — پرداخت زرین‌پال

**کار:** جدول payments/events؛ initiate؛ callback؛ verify ایدمپوتنت؛ آزادسازی hold؛ جدا بودن statusها.

**پذیرش:** دو بار callback یکسان → یک انتقال وضعیت؛ مبلغ mismatch رد؛ کلید merchant فقط سرور؛ نوبت بدون پرداخت موفق در حالت نهایی تعریف‌شده نمی‌ماند.

**تست:** replay callback؛ authority ناشناس؛ انقضای hold؛ initiate ایدمپوتنت با همان key.

---

### فاز ۵ — favorites + پروفایل + MinIO آواتار

**کار:** favorites idempotent؛ PATCH profile؛ `POST /users/me/avatar` multipart → MinIO؛ GC کلید قبلی.

**پذیرش:** `avatarPersisted: true` با URL پایدار؛ MIME/حجم محدود؛ SVG خام سرو نمی‌شود.

**تست:** toggle دوبار؛ آپلود过大؛ حذف آواتار (`null`).

---

### فاز ۶ — Owner خواندنی

**کار:** listOwned، getOwned (403/404)، dashboard با metrics و today/next.

**پذیرش:** کارمند کسب‌وکار دیگر forbidden؛ شمارش‌ها با نوبت‌های واقعی.

**تست:** جدول دسترسی 404 vs 403؛ dashboard کسب‌وکار خالی.

---

### فاز ۷ — Owner نوشتنی (سرویس → پرسنل → ساعت کاری)

**کار:** مطابق قرارداد service/employee/availability management؛ سیاست حذف؛ assignServices جایگزینی کامل؛ reset override = delete ردیف.

**پذیرش:** غیرفعال ≠ حذف؛ تاریخچه با snapshot؛ ذخیرهٔ اتمی هفته؛ برنامهٔ نفر ⊆ بازه‌های واقعی کسب‌وکار.

**تست:** حذف با live booking → conflict؛ assign سرویس کسب‌وکار دیگر → 404؛ validateSchedule هم‌پوشانی.

---

### فاز ۸ — شکاف‌های محصول (پس از تصمیم §۷)

**کار (به ترتیب وابستگی):** ظرفیت و معنای بدون‌پرسنل → لینک حساب پرسنل → ساخت کسب‌وکار → (اختیاری) employee mode خواندنی.

**پذیرش:** هر کدام با معیار محصول نوشته‌شده در ADR کوتاه.

---

### فاز ۹ — اتصال فرانت

**کار:** `Api*Service` در `vaqtino`؛ حذف مسیرهای mock از تولید؛ نگه‌داشتن mock برای dev اختیاری.

**پذیرش:** سناریوهای README فاز ۸–۱۲ روی API واقعی؛ بدون کوکی delta.

**تست:** e2e دود روی لاگین→رزرو→پرداخت sandbox→لغو.

---

## ۶. تصمیم‌های محصول در برابر فنی

### ۶.۱ نیازمند نظر محصول (بدون حدس در کد)

| ID | سؤال | وضعیت |
| --- | --- | --- |
| P1 / P1b | پرداخت آنلاین پیش‌فرض + پرداخت در محل به‌عنوان تنظیم | **قفل** → `PRODUCT-DECISIONS.md` |
| P2 | بعد از پرداخت موفق → `confirmed` | **قفل** |
| P3 | بدون پرسنل = ظرفیت عددی کسب‌وکار (پیش‌فرض ۱) | **قفل** |
| P7 / P7b | hold ۱۵ دقیقه؛ شکست/انقضا/callback نامعتبر آزاد می‌کند | **قفل** |
| P4 | سیاست لغو/جابجایی سراسری یا per-business؟ | باز |
| P5 | جریان ساخت کسب‌وکار و `pending_review` | باز |
| P6 | لینک پرسنل | باز |
| P8 | owner confirm/reject/no_show؟ | باز |
| P9 | nearby بدون لوکیشن | باز |
| P10 | صفحه‌بندی `listMine` | باز |

### ۶.۲ تصمیم فنی پیشنهادی (قابل اجرا بدون بلاک محصول؛ قابل‌بازنگری)

| ID | تصمیم |
| --- | --- |
| T1 | PostgreSQL + Lucid؛ نه Mongo |
| T2 | Exclusion/lock برای هم‌پوشانی زنده؛ نه فقط check اپلیکیشن |
| T3 | قیمت فقط سرور؛ `price` کلاینت حداکثر برای سیگنال `PRICE_CHANGED` |
| T4 | `payment` جدول جدا؛ callback ایدمپوتنت با `authority` + event log |
| T5 | Capabilities مشتق در `GET /auth/me` |
| T6 | وب: HttpOnly cookie؛ Capacitor: Bearer + secure storage |
| T7 | OTP و merchant keys فقط env سرور |
| T8 | اعلان/چت/نظر تا مصرف UI پیاده‌سازی کامل نشوند |
| T9 | `employee_services` جدول join؛ آرایه فقط در DTO |
| T10 | منطقهٔ زمانی پیش‌فرض `Asia/Tehran` روی business؛ ذخیره‌سازی `timestamptz` |
| T11 | شناسهٔ عمومی ULID/UUID opaque |
| T12 | پیام خطای کاربر فارسی از سرور؛ بدون stack به کلاینت |

تا P1–P3 روشن نشده، فاز ۳ می‌تواند با «پرداخت در محل / بدون زرین‌پال» ship شود و فاز ۴ پشت feature flag بماند.

---

## ۷. نگاشت فرانت → API (پیشنهادی؛ هنوز hard-code در UI نیست)

همان مسیرهای `API-CONTRACT.md` §۳ با این افزوده‌ها:

| افزوده | مسیر |
| --- | --- |
| شروع پرداخت | `POST /payments/zarinpal/initiate { bookingId, idempotencyKey }` → `{ paymentUrl, paymentId }` |
| بازگشت/verify | `GET/POST /payments/zarinpal/callback` (سرور) + `GET /payments/:id` برای UI |
| ساخت کسب‌وکار | `POST /owner/businesses` (پس از P5) |
| لینک پرسنل | `POST /owner/businesses/:id/employees/:eid/link` · `DELETE …/link` (پس از P6) |

تغییر قرارداد مبلغ: در `ApiBookingService.create`، body می‌تواند هنوز `price` بفرستد برای سازگاری؛ سرور مبلغ ذخیره‌شده را برمی‌گرداند در `GET /bookings/:id`.

---

## ۸. خروجی این مرحله و گام بعد

**انجام‌شده در این مرحله:** README مخزن + این سند طراحی/برنامه.

**گام بعد (با تأیید شما):** فاز ۰ اسکلت AdonisJS در همین مخزن، یا اول قفل کردن تصمیم‌های P1–P3 در یک ADR یک‌صفحه‌ای.

پیشنهاد ترتیب تصمیم محصول قبل از کد دامنه: **P1 → P3 → P2 → P7** (پرداخت و ظرفیت پیش از پیاده‌سازی قفل اسلات نهایی).
