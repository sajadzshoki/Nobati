<script setup lang="ts">
/**
 * بازگشت از درگاه پرداخت — وب و Capacitor.
 *
 * فقط شناسهٔ opaque (`rid` یا کوکی `wq_pending_payment`) برای پیدا کردن پرداخت
 * استفاده می‌شود. Authority/Status درگاه هرگز تصمیم UI را نمی‌سازند؛ نتیجه از
 * `getById`/`verify` بک‌اند می‌آید (`resolvePaymentReturn`).
 *
 * deep link: `vaqtino://payments/return?rid=…` توسط پلاگین `04.deep-links.client`
 * به همین مسیر هدایت می‌شود (اپ بسته یا باز).
 */
import { ServiceError } from '~/utils/errors'
import { closeExternalBrowser, extractPaymentReturnId } from '~/utils/capacitor'
import { resolvePaymentReturn } from '~/utils/payment-return'
definePageMeta({ access: 'auth', tabbar: false, header: false })

const route = useRoute()
const services = useServices()
const { recover, isUnauthorized } = useAuthRecovery()

const pendingPaymentCookie = useCookie<string | null>('wq_pending_payment', {
  default: () => null,
  sameSite: 'lax',
  maxAge: 60 * 60,
})

type UiStatus = 'checking' | 'failed' | 'needs_refund' | 'error'
const status = ref<UiStatus>('checking')
const errorMessage = ref<string | null>(null)
const bookingId = ref<string | null>(null)

/** جلوگیری از اجرای موازی وقتی deep link و onMounted هم‌زمان بیایند. */
const running = ref(false)

async function run(): Promise<void> {
  if (running.value) return
  running.value = true
  status.value = 'checking'
  errorMessage.value = null

  await closeExternalBrowser()

  const rid
    = extractPaymentReturnId(route.fullPath)
      || (route.query.rid as string | undefined)
      || (route.query.paymentId as string | undefined)
      || pendingPaymentCookie.value

  try {
    const outcome = await resolvePaymentReturn({
      rid: rid ?? null,
      getById: (id: string) => services.payments.getById(id),
      verify: (id: string) => services.payments.verify(id),
      isUnauthorized,
      errorMessage: (err: unknown) => toServiceError(err).message,
    })

    switch (outcome.kind) {
      case 'success':
        pendingPaymentCookie.value = null
        await navigateTo(`/booking/success?id=${outcome.bookingId}`, { replace: true })
        return
      case 'needs_refund':
        pendingPaymentCookie.value = null
        bookingId.value = outcome.bookingId
        status.value = 'needs_refund'
        return
      case 'failed':
        pendingPaymentCookie.value = null
        bookingId.value = outcome.bookingId
        status.value = 'failed'
        return
      case 'unauthorized':
        await recover(ServiceError.unauthorized())
        return
      case 'missing_id':
        status.value = 'error'
        errorMessage.value = 'اطلاعات پرداخت پیدا نشد. از فهرست نوبت‌ها وضعیت را بررسی کنید.'
        return
      case 'error':
        status.value = 'error'
        errorMessage.value = outcome.message
        return
    }
  }
  finally {
    running.value = false
  }
}

onMounted(run)
watch(() => route.fullPath, () => {
  void run()
})

useHead({ title: 'نتیجهٔ پرداخت' })
</script>

<template>
  <div class="flex min-h-dvh flex-col bg-background pt-safe">
    <div class="mx-auto flex w-full max-w-(--wq-content-max) flex-1 flex-col px-4 py-8">
      <div
        v-if="status === 'checking'"
        class="flex flex-1 flex-col items-center justify-center gap-3 py-12"
      >
        <UIcon name="i-lucide-loader" class="size-8 animate-spin text-primary" />
        <p class="t-body-sm text-foreground-secondary">
          در حال بررسی نتیجهٔ پرداخت...
        </p>
      </div>

      <AppErrorState
        v-else-if="status === 'error'"
        class="flex-1"
        title="بررسی نتیجهٔ پرداخت ممکن نشد"
        :description="errorMessage ?? undefined"
        retryable
        @retry="run()"
      />

      <AppEmptyState
        v-else-if="status === 'needs_refund'"
        class="flex-1"
        icon="i-lucide-badge-alert"
        title="پرداخت شما ثبت شد، اما نوبت دیگر معتبر نبود"
        description="مبلغ از حساب شما کسر شده است. تیم پشتیبانی وقتینو به‌زودی مبلغ را بازمی‌گرداند."
      >
        <WqButton
          :to="bookingId ? `/booking/success?id=${bookingId}` : '/bookings'"
          icon="i-lucide-list"
          class="mt-1 min-h-12"
        >
          مشاهدهٔ نوبت
        </WqButton>
        <WqButton to="/bookings" variant="tertiary" class="min-h-12">
          فهرست نوبت‌ها
        </WqButton>
      </AppEmptyState>

      <AppEmptyState
        v-else
        class="flex-1"
        icon="i-lucide-circle-x"
        title="پرداخت ناموفق بود"
        description="پرداخت تکمیل نشد یا لغو شد. می‌توانید دوباره از فهرست نوبت‌ها اقدام کنید."
      >
        <WqButton
          v-if="bookingId"
          :to="`/booking/success?id=${bookingId}`"
          icon="i-lucide-calendar"
          class="mt-1 min-h-12"
        >
          مشاهدهٔ نوبت
        </WqButton>
        <WqButton to="/bookings" icon="i-lucide-list" class="min-h-12">
          فهرست نوبت‌ها
        </WqButton>
      </AppEmptyState>
    </div>
  </div>
</template>
