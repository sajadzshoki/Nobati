import type { EntityId } from '~/types/common'
import type { InitiatePaymentResult, Payment } from '~/types/payment'
import { ServiceError } from '~/utils/errors'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { PaymentService } from './payment-service'

/**
 * پیاده‌سازی واقعی سرویس پرداخت — روی AdonisJS (زرین‌پال).
 *   POST /payments/zarinpal/request · POST /payments/:id/verify · GET /payments/:id
 */
export class ApiPaymentService implements PaymentService {
  constructor(private readonly http: ApiHttpClient) {}

  async initiate(
    bookingId: EntityId,
    idempotencyKey: string,
    options?: { returnClient?: 'web' | 'native' }
  ): Promise<InitiatePaymentResult> {
    return this.http.request<InitiatePaymentResult>('/payments/zarinpal/request', {
      method: 'POST',
      body: {
        bookingId,
        idempotencyKey,
        ...(options?.returnClient ? { returnClient: options.returnClient } : {}),
      },
      headers: { 'Idempotency-Key': idempotencyKey },
    })
  }

  async getById(id: EntityId): Promise<Payment | null> {
    try {
      return await this.http.request<Payment>(`/payments/${id}`)
    }
    catch (error) {
      if (error instanceof ServiceError && error.code === 'NOT_FOUND') return null
      throw error
    }
  }

  async verify(id: EntityId): Promise<Payment> {
    return this.http.request<Payment>(`/payments/${id}/verify`, { method: 'POST' })
  }
}
