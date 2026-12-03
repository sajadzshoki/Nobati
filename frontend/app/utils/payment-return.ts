/**
 * منطق خالص صفحهٔ بازگشت پرداخت — قابل‌تست بدون Nuxt.
 *
 * منبع حقیقت همیشه پاسخ API است؛ پارامترهای URL فقط شناسهٔ opaque (`rid`) را
 * حمل می‌کنند و Status/Authority درگاه هرگز تصمیم UI را نمی‌سازند.
 */

export type PaymentReturnOutcome =
  | { kind: 'success'; bookingId: string }
  | { kind: 'needs_refund'; bookingId: string }
  | { kind: 'failed'; bookingId: string | null }
  | { kind: 'unauthorized' }
  | { kind: 'missing_id' }
  | { kind: 'error'; message: string }

export type PaymentSnapshot = {
  id: string
  bookingId: string
  status: string
}

/**
 * پس از داشتن شناسهٔ opaque:
 * 1) اگر پرداخت از قبل settled است → از GET استفاده کن (idempotent، بدون verify دوباره)
 * 2) وگرنه verify را صدا بزن
 * 3) نتیجه را به outcome UI نگاشت کن
 */
export async function resolvePaymentReturn(input: {
  rid: string | null
  getById: (id: string) => Promise<PaymentSnapshot | null>
  verify: (id: string) => Promise<PaymentSnapshot>
  isUnauthorized: (error: unknown) => boolean
  errorMessage: (error: unknown) => string
}): Promise<PaymentReturnOutcome> {
  if (!input.rid) return { kind: 'missing_id' }

  try {
    let payment = await input.getById(input.rid)
    const settled = payment
      && ['paid', 'needs_refund', 'failed', 'cancelled', 'expired', 'refunded'].includes(payment.status)

    if (!settled) {
      payment = await input.verify(input.rid)
    }
    if (!payment) return { kind: 'missing_id' }

    if (payment.status === 'paid') {
      return { kind: 'success', bookingId: payment.bookingId }
    }
    if (payment.status === 'needs_refund') {
      return { kind: 'needs_refund', bookingId: payment.bookingId }
    }
    return { kind: 'failed', bookingId: payment.bookingId }
  }
  catch (error) {
    if (input.isUnauthorized(error)) return { kind: 'unauthorized' }
    return { kind: 'error', message: input.errorMessage(error) }
  }
}
