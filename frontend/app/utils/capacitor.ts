/**
 * تشخیص و ابزارهای پوستهٔ Capacitor — بدون وابستگی اجباری به native در build وب.
 */

export function isNativePlatform(): boolean {
  if (!import.meta.client) return false
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
  return cap?.isNativePlatform?.() === true
}

export type PaymentReturnClient = 'web' | 'native'

/** کلاینتی که بک‌اند باید بعد از callback زرین‌پال به آن برگرداند. */
export function paymentReturnClient(): PaymentReturnClient {
  return isNativePlatform() ? 'native' : 'web'
}

/**
 * باز کردن URL درگاه پرداخت.
 * روی native از Browser (Chrome Custom Tabs / SFSafariViewController) استفاده می‌شود
 * تا پس از deep link بتوان به اپ برگشت؛ روی وب همان ناوبری کامل صفحه است.
 */
export async function openExternalUrl(url: string): Promise<void> {
  if (import.meta.client && isNativePlatform()) {
    try {
      const mod = await import('@capacitor/browser')
      await mod.Browser.open({ url })
      return
    }
    catch {
      // پلاگین در دسترس نبود — ادامه با ناوبری معمولی
    }
  }
  window.location.href = url
}

/**
 * بستن مرورگر درون‌اپی پس از دریافت deep link پرداخت (اگر باز مانده باشد).
 */
export async function closeExternalBrowser(): Promise<void> {
  if (!import.meta.client || !isNativePlatform()) return
  try {
    const mod = await import('@capacitor/browser')
    await mod.Browser.close()
  }
  catch {
    // ignore
  }
}

/**
 * استخراج `rid` (شناسهٔ opaque پرداخت) از URL عمیق یا مسیر وب.
 * فقط `rid` / `paymentId` خوانده می‌شود — هرگز به Status/Authority درگاه اعتماد نمی‌شود.
 */
export function extractPaymentReturnId(urlOrPath: string): string | null {
  try {
    const normalized = urlOrPath.includes('://')
      ? urlOrPath
      : `https://waqtino.local${urlOrPath.startsWith('/') ? '' : '/'}${urlOrPath}`
    const u = new URL(normalized)
    const rid = u.searchParams.get('rid') || u.searchParams.get('paymentId')
    return rid && rid.trim().length > 0 ? rid.trim() : null
  }
  catch {
    return null
  }
}

/**
 * آیا این URL مربوط به بازگشت پرداخت وقتینو است؟
 * پشتیبانی: /payments/return ، vaqtino://payments/return ، https host/payments/return
 */
export function isPaymentReturnUrl(url: string): boolean {
  try {
    if (url.startsWith('vaqtino://')) {
      return url.includes('payments/return')
    }
    const u = new URL(url)
    return u.pathname.replace(/\/$/, '') === '/payments/return'
  }
  catch {
    return url.includes('/payments/return')
  }
}
