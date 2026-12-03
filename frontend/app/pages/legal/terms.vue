<script setup lang="ts">
/**
 * قوانین و شرایط استفاده از نوبتی — صفحهٔ عمومی بدون نیاز به ورود.
 */
definePageMeta({ access: 'public', tabbar: false })
useHead({ title: 'قوانین استفاده — نوبتی' })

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
      <h1 class="t-h2 text-foreground-strong">قوانین و شرایط استفاده</h1>
    </div>

    <div class="flex flex-col gap-5 rounded-xl border border-line bg-surface p-5 leading-7 text-foreground-secondary">
      <section>
        <h2 class="t-h3 mb-1.5 text-foreground-strong">۱. پذیرش شرایط</h2>
        <p class="t-body-sm">
          ورود به سامانهٔ نوبتی با شمارهٔ موبایل و استفاده از خدمات رزرو نوبت، به‌منزلهٔ پذیرش قوانین زیر است.
        </p>
      </section>

      <section>
        <h2 class="t-h3 mb-1.5 text-foreground-strong">۲. رزرو نوبت و مهلت پرداخت</h2>
        <p class="t-body-sm">
          برای نوبت‌های دارای پرداخت آنلاین، زمان انتخابی به مدت ۱۵ دقیقه در وضعیت انتظار پرداخت نگه داشته
          می‌شود. در صورت عدم تکمیل پرداخت در این بازه، نوبت به‌طور خودکار لغو و زمان آن آزاد می‌شود.
        </p>
      </section>

      <section>
        <h2 class="t-h3 mb-1.5 text-foreground-strong">۳. لغو، جابه‌جایی و تغییر قیمت</h2>
        <p class="t-body-sm">
          امکان لغو و جابه‌جایی نوبت مطابق پنجرهٔ زمانی تعیین‌شده توسط هر کسب‌وکار (پیش‌فرض ۲ ساعت پیش از
          شروع نوبت) فراهم است. قیمت و مدت خدمت در لحظهٔ ثبت نهایی نوبت ملاک عمل خواهد بود.
        </p>
      </section>

      <section>
        <h2 class="t-h3 mb-1.5 text-foreground-strong">۴. مسئولیت صاحبان کسب‌وکار</h2>
        <p class="t-body-sm">
          صاحبان کسب‌وکار موظف‌اند ساعات کاری، خدمات، قیمت‌ها و وضعیت پرسنل خود را دقیق و به‌روز نگه دارند و
          نوبت‌های تأییدشده را مطابق برنامهٔ اعلام‌شده ارائه دهند.
        </p>
      </section>

      <section>
        <h2 class="t-h3 mb-1.5 text-foreground-strong">۵. استفادهٔ مجاز و امنیت</h2>
        <p class="t-body-sm">
          هرگونه تلاش برای اخلال در سامانه، ارسال درخواست‌های خودکار انبوه یا سوءاستفاده از کدهای تأیید مجاز
          نیست و ممکن است به محدودیت دسترسی منجر شود.
        </p>
      </section>
    </div>

    <div class="mt-4 flex justify-center gap-4">
      <NuxtLink to="/legal/privacy" class="t-body-sm font-medium text-primary hover:underline">
        حریم خصوصی
      </NuxtLink>
    </div>
  </div>
</template>
