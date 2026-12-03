<script setup lang="ts">
import { DEV_PHONE_ADMIN } from '~/services/mocks/users'

definePageMeta({ layout: false, access: 'public', tabbar: false, header: false })
useHead({ title: 'ورود مدیر سیستم | پنل مدیریت نوبتی' })

const route = useRoute()
const config = useRuntimeConfig()
const toast = useAppToast()
const { user, isAuthenticated, requestOtp, verifyOtp, logout, pending } = useAuth()
const { isAdmin } = useUserMode()

const isMock = computed(() => config.public.apiMode === 'mock')

const step = ref<'phone' | 'otp'>('phone')
const phone = ref('')
const phoneError = ref<string | false>(false)
const code = ref<number[]>([])
const codeError = ref<string | null>(null)

const redirectTarget = computed(() =>
  typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/admin')
    ? route.query.redirect
    : '/admin'
)

watchEffect(() => {
  if (isAuthenticated.value && isAdmin.value) {
    void navigateTo(redirectTarget.value, { replace: true })
  }
})

/* ——— تایمر ارسال مجدد OTP ——— */
const secondsLeft = ref(0)
let timer: ReturnType<typeof setInterval> | undefined

function restartTimer(seconds = 120) {
  clearInterval(timer)
  secondsLeft.value = seconds
  timer = setInterval(() => {
    secondsLeft.value = Math.max(0, secondsLeft.value - 1)
    if (secondsLeft.value === 0) clearInterval(timer)
  }, 1000)
}
onBeforeUnmount(() => clearInterval(timer))

const timerLabel = computed(() => {
  const m = Math.floor(secondsLeft.value / 60)
  const s = secondsLeft.value % 60
  return `${toFaDigits(m)}:${toFaDigits(String(s).padStart(2, '0'))}`
})

async function submitPhone() {
  const normalized = normalizeDigits(phone.value).replace(/\s/g, '')
  if (!isValidIranianMobile(normalized)) {
    phoneError.value = 'شماره موبایل معتبر نیست. مثال: ۰۹۱۲۰۰۰۰۰۰۰'
    return
  }
  phoneError.value = false
  try {
    // اگر با حساب عادی وارد شده باشد، قبل از ورود مدیر نشست قبلی پاک می‌شود
    if (isAuthenticated.value && !isAdmin.value) {
      await logout()
    }
    const res = await requestOtp(normalized)
    phone.value = normalized
    code.value = []
    codeError.value = null
    step.value = 'otp'
    restartTimer(res.expiresIn)
    toast.info('کد تأیید برای شماره مدیر ارسال شد.', 'i-lucide-shield-check')
  }
  catch (err) {
    toast.error(toServiceError(err).message)
  }
}

async function submitOtp(value?: (number | undefined)[]) {
  const digits = (value ?? code.value).filter((d): d is number => d !== undefined).join('')
  if (digits.length < 4) {
    codeError.value = 'کد ۴ رقمی را کامل وارد کنید.'
    return
  }
  codeError.value = null
  try {
    const session = await verifyOtp(phone.value, digits)
    const hasAdminCap = session.user.capabilities.some((c) => c.kind === 'admin')
    if (!hasAdminCap) {
      await logout()
      code.value = []
      step.value = 'phone'
      phoneError.value = 'این شماره موبایل دسترسی مدیر سیستم ندارد.'
      toast.error('این شماره موبایل دسترسی مدیر سیستم ندارد.')
      return
    }
    toast.success('ورود به پنل مدیریت انجام شد.')
    await navigateTo(redirectTarget.value, { replace: true })
  }
  catch (err) {
    codeError.value = toServiceError(err).message
    code.value = []
  }
}

async function resend() {
  if (secondsLeft.value > 0) return
  try {
    const res = await requestOtp(phone.value)
    code.value = []
    restartTimer(res.expiresIn)
    toast.info('کد تأیید دوباره ارسال شد.')
  }
  catch (err) {
    toast.error(toServiceError(err).message)
  }
}

async function signOutCurrent() {
  await logout()
  toast.info('از حساب فعلی خارج شدید؛ اکنون با شماره مدیر وارد شوید.')
}

function fillDevAdmin() {
  phone.value = DEV_PHONE_ADMIN
  phoneError.value = false
}

function fillDevCode() {
  code.value = config.public.mockOtpCode.split('').map(Number)
}
</script>

<template>
  <div
    dir="rtl"
    class="flex min-h-dvh flex-col items-center justify-center bg-slate-950 px-4 py-10 text-slate-100 pt-safe pb-safe"
  >
    <div class="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/95 p-6 shadow-2xl sm:p-8">
      <div class="mb-6 flex flex-col items-center text-center">
        <div class="mb-3 inline-flex size-12 items-center justify-center rounded-2xl bg-teal-600/20 text-teal-400 ring-1 ring-teal-500/30">
          <Icon name="i-lucide-shield-check" class="size-6" />
        </div>
        <h1 class="text-xl font-bold text-white">ورود به پنل مدیریت نوبتی</h1>
        <p class="mt-1 text-xs text-slate-400">
          درگاه اختصاصی مدیران سیستم (System Admin Portal)
        </p>
      </div>

      <!-- اخطار حساب غیرادمینِ فعال -->
      <div
        v-if="isAuthenticated && !isAdmin"
        class="mb-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200"
      >
        <p class="font-medium">
          شما اکنون با شماره <span class="font-mono" dir="ltr">{{ user?.phone }}</span> (حساب عادی) وارد شده‌اید.
        </p>
        <p class="mt-1 text-amber-200/80">
          با وارد کردن شماره مدیر سیستم، نشست فعلی جایگزین می‌شود.
        </p>
        <button
          type="button"
          class="mt-2.5 inline-flex items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
          @click="signOutCurrent"
        >
          <Icon name="i-lucide-log-out" class="size-3.5" />
          <span>خروج از حساب فعلی</span>
        </button>
      </div>

      <!-- مرحله ۱: شماره موبایل مدیر -->
      <form v-if="step === 'phone'" class="space-y-4" novalidate @submit.prevent="submitPhone">
        <WqPhoneInput
          v-model="phone"
          :error="phoneError"
          required
          :hint="phoneError ? undefined : 'فقط شماره‌های دارای نقش مدیریت امکان ورود دارند'"
          @update:model-value="phoneError = false"
        />

        <WqButton type="submit" :loading="pending" block icon="i-lucide-shield">
          دریافت کد تأیید مدیریت
        </WqButton>

        <div
          v-if="isMock"
          class="rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 p-3 text-xs text-slate-300"
        >
          <p class="flex items-center gap-1.5 font-medium text-teal-300">
            <Icon name="i-lucide-flask-conical" class="size-4" />
            <span>حالت آزمایشی (Mock OTP: {{ toFaDigits(config.public.mockOtpCode) }})</span>
          </p>
          <div class="mt-2 flex items-center justify-between gap-2">
            <span>شماره مدیر آزمایشی:</span>
            <button
              type="button"
              class="rounded-lg border border-teal-500/40 bg-teal-500/10 px-2.5 py-1 font-mono text-teal-300 hover:bg-teal-500/20"
              dir="ltr"
              @click="fillDevAdmin"
            >
              {{ DEV_PHONE_ADMIN }}
            </button>
          </div>
        </div>
      </form>

      <!-- مرحله ۲: کد تأیید OTP -->
      <form v-else class="flex flex-col items-center space-y-5" novalidate @submit.prevent="submitOtp()">
        <div class="w-full text-center">
          <p class="text-xs text-slate-400">
            کد ۴ رقمی به شماره
            <span class="font-mono font-semibold text-white" dir="ltr">{{ formatPhoneFa(phone) }}</span>
            ارسال شد.
          </p>
        </div>

        <UFormField :error="codeError ?? undefined" size="lg" :ui="{ error: 'text-center' }">
          <UPinInput
            v-model="code"
            :length="4"
            type="number"
            otp
            size="xl"
            autofocus
            dir="ltr"
            :ui="{ base: 't-num' }"
            @complete="submitOtp"
            @update:model-value="codeError = null"
          />
        </UFormField>

        <WqButton type="submit" :loading="pending" block icon="i-lucide-check">
          ورود به پنل مدیریت
        </WqButton>

        <div class="flex w-full items-center justify-between text-xs">
          <button
            type="button"
            class="text-slate-400 hover:text-white"
            @click="step = 'phone'; code = []; codeError = null"
          >
            ویرایش شماره
          </button>

          <span v-if="secondsLeft > 0" class="text-slate-400">
            ارسال مجدد تا <span class="font-mono text-slate-200">{{ timerLabel }}</span>
          </span>
          <button
            v-else
            type="button"
            class="font-medium text-teal-400 hover:text-teal-300"
            @click="resend"
          >
            ارسال مجدد کد
          </button>
        </div>

        <div
          v-if="isMock"
          class="flex w-full items-center justify-between rounded-xl border border-dashed border-slate-700 bg-slate-950/60 px-3 py-2 text-xs text-slate-300"
        >
          <span>کد آزمایشی: {{ toFaDigits(config.public.mockOtpCode) }}</span>
          <button
            type="button"
            class="font-medium text-teal-400 hover:text-teal-300"
            @click="fillDevCode"
          >
            درج خودکار
          </button>
        </div>
      </form>

      <div class="mt-6 border-t border-slate-800 pt-4 text-center">
        <NuxtLink to="/" class="text-xs text-slate-400 transition hover:text-white">
          بازگشت به صفحه اصلی نوبتی
        </NuxtLink>
      </div>
    </div>
  </div>
</template>
