import {
  closeExternalBrowser,
  extractPaymentReturnId,
  isNativePlatform,
  isPaymentReturnUrl,
} from '~/utils/capacitor'

/**
 * شنود deep link / Universal-style custom scheme برای بازگشت از درگاه پرداخت.
 *
 * وقتی زرین‌پال → بک‌اند verify → ریدایرکت به `vaqtino://payments/return?rid=…`
 * انجام می‌شود، این پلاگین اپ را (از حالت بسته یا پس‌زمینه) باز می‌کند و به
 * مسیر Nuxt `/payments/return?rid=…` می‌برد. منبع حقیقت همچنان API است.
 */
export default defineNuxtPlugin(() => {
  if (!import.meta.client) return

  async function handleUrl(url: string) {
    if (!isPaymentReturnUrl(url)) return
    await closeExternalBrowser()
    const rid = extractPaymentReturnId(url)
    const path = rid ? `/payments/return?rid=${encodeURIComponent(rid)}` : '/payments/return'
    await navigateTo(path, { replace: true })
  }

  void (async () => {
    if (!isNativePlatform()) return
    try {
      const { App } = await import('@capacitor/app')

      const launch = await App.getLaunchUrl()
      if (launch?.url) await handleUrl(launch.url)

      await App.addListener('appUrlOpen', (event) => {
        if (event.url) void handleUrl(event.url)
      })
    }
    catch {
      // پلاگین App در دسترس نیست (وب) — نادیده
    }
  })()
})
