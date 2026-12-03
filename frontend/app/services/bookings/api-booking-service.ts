import type { Booking } from '~/types/booking'
import type { EntityId } from '~/types/common'
import type {
  BookingValidationResult,
  CreateBookingErrorResponse,
  CreateBookingRequest,
  CreateBookingResponse
} from '~/types/booking-flow'
import type { ApiHttpClient } from '~/services/api/http-client'
import type {
  BookingScope,
  BookingService,
  CancelBookingErrorResponse,
  CancelBookingRequest,
  CancelBookingResponse,
  RescheduleBookingErrorResponse,
  RescheduleBookingRequest,
  RescheduleBookingResponse
} from './booking-service'

/**
 * پیاده‌سازی واقعی سرویس رزرو — روی AdonisJS.
 *
 * همهٔ اکشن‌ها همان قرارداد اتحادیهٔ «موفق/ناموفق» را از بک‌اند می‌گیرند
 * (`docs/API-IMPLEMENTATION.md` → «نوبت‌ها»)؛ این لایه فقط مسیر HTTP را
 * می‌سازد، منطق دامنه سمت سرور است.
 */
export class ApiBookingService implements BookingService {
  constructor(private readonly http: ApiHttpClient) {}

  async listMine(scope: BookingScope = 'upcoming'): Promise<Booking[]> {
    return this.http.request<Booking[]>('/bookings/mine', { query: { scope } })
  }

  async getById(id: EntityId): Promise<Booking | null> {
    const response = await this.http.request<Booking | null>(`/bookings/${id}`)
    return response ?? null
  }

  async create(request: CreateBookingRequest): Promise<CreateBookingResponse | CreateBookingErrorResponse> {
    return this.http.request<CreateBookingResponse | CreateBookingErrorResponse>('/bookings', {
      method: 'POST',
      body: request
    })
  }

  async validateDraft(request: CreateBookingRequest): Promise<BookingValidationResult> {
    return this.http.request<BookingValidationResult>('/bookings/validate', {
      method: 'POST',
      body: request
    })
  }

  async cancel(request: CancelBookingRequest): Promise<CancelBookingResponse | CancelBookingErrorResponse> {
    return this.http.request<CancelBookingResponse | CancelBookingErrorResponse>(
      `/bookings/${request.bookingId}/cancel`,
      { method: 'POST', body: { reason: request.reason } }
    )
  }

  async reschedule(
    request: RescheduleBookingRequest
  ): Promise<RescheduleBookingResponse | RescheduleBookingErrorResponse> {
    return this.http.request<RescheduleBookingResponse | RescheduleBookingErrorResponse>(
      `/bookings/${request.bookingId}/reschedule`,
      { method: 'POST', body: { newStart: request.newStart, newEnd: request.newEnd } }
    )
  }

  /** در حالت api کش محلی‌ای وجود ندارد — این ابزار فقط برای mock معنا داشت. */
  async resetLocalChanges(): Promise<void> {}
}
