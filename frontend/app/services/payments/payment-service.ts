import type { EntityId } from '~/types/common'
import type { InitiatePaymentResult, Payment } from '~/types/payment'

/**
 * قرارداد سرویس پرداخت (زرین‌پال، فاز اتصال بک‌اند).
 *
 * جریان مفهومی:
 *   ثبت نوبت (`paymentRequired: true`) → initiate → هدایت به درگاه
 *   → بازگشت کاربر (`/payments/return`) → verify → موفق/نیازمند بازگشت وجه/ناموفق
 *
 * فقط در حالت `api` معنا دارد؛ `MockPaymentService` عمداً پیاده‌سازی واقعی
 * ندارد (نوبت‌های mock هیچ‌وقت `paymentRequired` نمی‌شوند).
 */
export interface PaymentService {
  /**
   * شروع پرداخت.
   * `returnClient`: وب یا native — بک‌اند بعد از callback زرین‌پال به همان کلاینت
   * با `rid` opaque برمی‌گرداند (نه Status/Authority درگاه).
   */
  initiate(
    bookingId: EntityId,
    idempotencyKey: string,
    options?: { returnClient?: 'web' | 'native' }
  ): Promise<InitiatePaymentResult>
  /** `null` = پرداختی با این شناسه برای کاربر جاری نیست. */
  getById(id: EntityId): Promise<Payment | null>
  /** استعلام نتیجهٔ واقعی از درگاه — idempotent (چند بار صدازدن امن است). */
  verify(id: EntityId): Promise<Payment>
}
