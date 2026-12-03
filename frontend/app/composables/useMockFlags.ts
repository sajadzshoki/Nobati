/**
 * کلیدهای شبیه‌سازی mock — فقط وقتی apiMode='mock' معنا دارد.
 * امکان تست حالت‌های loading/success/empty/error بدون بک‌اند واقعی.
 * در نبود کانتکست فعال Nuxt (مثلاً فراخوانی بعد از await) به حالت غیرفعال خنثی
 * برمی‌گردد تا خطای [NUXT_E1001] رخ ندهد.
 */
export function useMockFlags() {
  const nuxtApp = tryUseNuxtApp()
  if (!nuxtApp) {
    return {
      enabled: computed(() => false),
      forceError: ref(false),
      forceEmpty: ref(false),
      forceUnauthorized: ref(false),
    }
  }

  const config = useRuntimeConfig()
  const enabled = computed(() => config.public.apiMode === 'mock')

  /** همهٔ خواندن‌ها با خطای شبکه جواب داده شوند */
  const forceError = useState<boolean>('mock:force-error', () => false)
  /** همهٔ خواندن‌ها نتیجهٔ خالی برگردانند */
  const forceEmpty = useState<boolean>('mock:force-empty', () => false)
  /**
   * همهٔ درخواست‌های کاربر-محور پاسخ ۴۰۱ بگیرند — برای آزمایش مسیر
   * «نشست نامعتبر → پاک‌سازی مرکزی نشست → هدایت به ورود» (بدون تایمر جعلی).
   */
  const forceUnauthorized = useState<boolean>('mock:force-unauthorized', () => false)

  return { enabled, forceError, forceEmpty, forceUnauthorized }
}
