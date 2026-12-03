import type { EntityId } from '~/types/common'
import type { InitiatePaymentResult, Payment } from '~/types/payment'
import { ServiceError } from '~/utils/errors'
import type { PaymentService } from './payment-service'

/**
 * پیاده‌سازی mock سرویس پرداخت.
 *
 * نوبت‌های mock هیچ‌وقت `paymentRequired: true` برنمی‌گردانند (`MockBookingService`
 * پرداخت آنلاین را مدل نمی‌کند)، پس این کلاس در مسیر عادی هرگز صدا زده
 * نمی‌شود. اگر صدا زده شد (مثلاً کد UI ناخواسته)، خطای فارسی روشن می‌دهد به‌جای
 * جعل‌کردن یک پرداخت موفق دروغین.
 */
export class MockPaymentService implements PaymentService {
  async initiate(): Promise<InitiatePaymentResult> {
    throw new ServiceError(
      'PAYMENT.MOCK_UNSUPPORTED',
      'پرداخت آنلاین فقط در حالت اتصال به بک‌اند واقعی (api) در دسترس است.'
    )
  }

  async getById(_id: EntityId): Promise<Payment | null> {
    return null
  }

  async verify(): Promise<Payment> {
    throw new ServiceError(
      'PAYMENT.MOCK_UNSUPPORTED',
      'پرداخت آنلاین فقط در حالت اتصال به بک‌اند واقعی (api) در دسترس است.'
    )
  }
}
