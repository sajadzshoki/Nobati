<script setup lang="ts">
/**
 * حریم خصوصی نوبتی — صفحهٔ عمومی بدون نیاز به ورود.
 */
definePageMeta({ access: 'public', tabbar: false })
useHead({ title: 'حریم خصوصی — نوبتی' })

const router = useRouter()
function goBack() {
  if (import.meta.client && window.history.length > 1) {
    router.back()
    return
  }
  void navigateTo('/login')
}
</script>

<template>
  <div class="pb-10">
    <div class="mb-4 flex items-center gap-2 border-b border-line pb-3">
      <button
        type="button"
        class="pressable flex size-10 items-center justify-center rounded-full hover:bg-surface-muted"
        aria-label="بازگشت"
        @click="goBack"
      >
        <UIcon name="i-lucide-arrow-right" class="size-5 text-foreground" />
      </button>
      <h1 class="t-h2 text-foreground-strong">حریم خصوصی</h1>
    </div>

    <div class="flex flex-col gap-5 rounded-xl border border-line bg-surface p-5 leading-7 text-foreground-secondary">
      <section>
        <h2 class="t-h3 mb-1.5 text-foreground-strong">۱. اطلاعاتی که گردآوری می‌کنیم</h2>
        <p class="t-body-sm">
          نوبتی برای احراز هویت و اطلاع‌رسانی دربارهٔ نوبت‌های شما فقط شمارهٔ موبایل، نام و نام خانوادگی،
          تصویر پروفایل اختیاری و سوابق نوبت‌ها و تراکنش‌های پرداخت را ذخیره می‌کند.
        </p>
      </section>

      <section>
        <h2 class="t-h3 mb-1.5 text-foreground-strong">۲. نحوهٔ استفاده از شمارهٔ موبایل و کد یک‌بارمصرف</h2>
        <p class="t-body-sm">
          شمارهٔ موبایل شما صرفاً برای ارسال کد تأیید پیامکی (OTP)، نمایش اطلاعات تماس به کسب‌وکارِ
          انتخابی هنگام رزرو نوبت، و ارسال پیام‌های مرتبط با وضعیت نوبت به کار می‌رود. شمارهٔ شما در اختیار
          اشخاص ثالث تبلیغاتی قرار نمی‌گیرد.
        </p>
      </section>

      <section>
        <h2 class="t-h3 mb-1.5 text-foreground-strong">۳. پرداخت آنلاین و امنیت داده</h2>
        <p class="t-body-sm">
          اطلاعات کارت بانکی شما در درگاه پرداخت رسمی پردازش می‌شود و نوبتی هیچ‌گاه شمارهٔ کارت کامل یا رمز
          پویا را دریافت یا ذخیره نمی‌کند. متادیتای تصاویر پروفایل آپلودشده پیش از ذخیره پاک‌سازی می‌شود.
        </p>
      </section>

      <section>
        <h2 class="t-h3 mb-1.5 text-foreground-strong">۴. دسترسی موقعیت مکانی</h2>
        <p class="t-body-sm">
          درخواست موقعیت مکانی فقط هنگام انتخاب گزینهٔ «نزدیک من» و با اجازهٔ صریح شما انجام می‌شود و بدون
          درخواست شما در پس‌زمینه ردیابی نمی‌شود.
        </p>
      </section>

      <section>
        <h2 class="t-h3 mb-1.5 text-foreground-strong">۵. حذف حساب و ناشناس‌سازی داده‌ها</h2>
        <p class="t-body-sm">
          شما می‌توانید هر زمان پس از تکلیف نوبت‌های فعال و کسب‌وکارهای در حال مالکیت، از بخش «تنظیمات ←
          حذف حساب کاربری» اطلاعات هویتی خود را به‌طور کامل ناشناس و نشست‌های فعال را باطل کنید.
        </p>
      </section>
    </div>

    <div class="mt-4 flex justify-center gap-4">
      <NuxtLink to="/legal/terms" class="t-body-sm font-medium text-primary hover:underline">
        قوانین و شرایط استفاده
      </NuxtLink>
    </div>
  </div>
</template>
