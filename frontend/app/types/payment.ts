/**
 * دامنهٔ «پرداخت» (فاز اتصال بک‌اند) — فقط در حالت `api` معنا دارد؛ در حالت
 * mock نوبت‌ها همیشه بدون پرداخت آنلاین ساخته می‌شوند
 * (`CreateBookingResponse.paymentRequired` هیچ‌وقت `true` نیست).
 *
 * enum دقیقاً همان مقادیر ستون `payments.status` در بک‌اند است
 * (`database/migrations/*_create_payments_table.ts` + افزودن `needs_refund`):
 *   initiated → redirecting → paid | failed | cancelled | expired | refunded
 *   paid‌ای که نوبتش دیگر قابل‌تأیید نبود → needs_refund (پول واقعی، بازگشت دستی)
 */
export type PaymentStatus =
  | 'initiated'
  | 'redirecting'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'refunded'
  | 'needs_refund'

export interface Payment {
  id: EntityId
  bookingId: EntityId
  /** به تومان — همان چیزی که از `booking.price` مشتق شده (نه ریال). */
  amount: Toman
  status: PaymentStatus
  authority: string | null
  refId: string | null
  paidAt: ISODateTime | null
  expiresAt: ISODateTime
  /** فقط در پاسخ `initiate` می‌آید — آدرس درگاه/بازگشت برای هدایت کاربر. */
  paymentUrl?: string
  /** فقط وقتی `status === 'needs_refund'` — یعنی نیاز به بازگشت دستی وجه توسط پشتیبانی. */
  opsAction?: 'refund_required'
}

/** پاسخ `initiate` — همیشه `paymentUrl` دارد (بر خلاف `Payment` عمومی). */
export interface InitiatePaymentResult extends Payment {
  paymentUrl: string
}
