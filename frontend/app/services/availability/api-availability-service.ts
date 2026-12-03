import type { EntityId } from '~/types/common'
import type {
  AvailabilityInterval,
  AvailabilityQuery,
  DateAvailabilityEntry,
  DayAvailability,
  DayAvailabilityStatus,
  TimeSlot
} from '~/types/availability'
import { ServiceError } from '~/utils/errors'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { AvailabilityService } from './availability-service'

/** پاسخ خام `GET /businesses/:id/availability` — `window` یک بازه یا `null` است (نه فهرست). */
interface BackendDayAvailability {
  date: string
  status: DayAvailabilityStatus
  slots: TimeSlot[]
  window: AvailabilityInterval | null
  message: string | null
}

interface BackendDateAvailabilityEntry {
  date: string
  status: DayAvailabilityStatus
  hasAvailableSlots: boolean
}

/**
 * پیاده‌سازی واقعی خواندن دسترس‌پذیری — روی AdonisJS.
 *
 *   GET /businesses/:id/availability        → getDayAvailability
 *   GET /businesses/:id/availability/range   → getDateAvailability (نوار تاریخ)
 *   GET /businesses/:id/slots                → getSlots
 *
 * تنها نگاشت واقعی: `window` بک‌اند یک بازهٔ تکی (`{start,end}` یا `null`)
 * است؛ دامنهٔ فرانت `AvailabilityInterval[]` می‌خواهد.
 */
export class ApiAvailabilityService implements AvailabilityService {
  constructor(private readonly http: ApiHttpClient) {}

  async getDayAvailability(query: AvailabilityQuery): Promise<DayAvailability> {
    if (!query.businessId) throw ServiceError.validation('کسب‌وکار مشخص نشده است.')
    const response = await this.http.request<BackendDayAvailability>(
      `/businesses/${query.businessId}/availability`,
      {
        query: {
          date: query.date,
          serviceId: query.serviceId ?? undefined,
          employeeId: query.employeeId ?? undefined
        }
      }
    )
    return this.mapDay(response)
  }

  async getDateAvailability(
    businessId: EntityId,
    dates: string[],
    options: { serviceId?: EntityId | null, employeeId?: EntityId | null } = {}
  ): Promise<DateAvailabilityEntry[]> {
    if (!businessId) throw ServiceError.validation('کسب‌وکار مشخص نشده است.')
    if (dates.length === 0) return []

    // بک‌اند بازه‌ای (`from`/`to`) می‌گیرد؛ فرانت فهرست تاریخ‌های پیاپی می‌دهد
    const from = dates[0]
    const to = dates[dates.length - 1]
    const response = await this.http.request<BackendDateAvailabilityEntry[]>(
      `/businesses/${businessId}/availability/range`,
      {
        query: {
          from,
          to,
          serviceId: options.serviceId ?? undefined,
          employeeId: options.employeeId ?? undefined
        }
      }
    )
    return response.map(entry => ({
      date: entry.date,
      status: entry.status,
      hasAvailableSlots: entry.hasAvailableSlots
    }))
  }

  async getSlots(
    businessId: EntityId,
    date: string,
    employeeId?: EntityId,
    serviceId?: EntityId
  ): Promise<TimeSlot[]> {
    return this.http.request<TimeSlot[]>(`/businesses/${businessId}/slots`, {
      query: { date, employeeId, serviceId }
    })
  }

  private mapDay(response: BackendDayAvailability): DayAvailability {
    return {
      date: response.date,
      status: response.status,
      slots: response.slots ?? [],
      window: response.window ? [response.window] : [],
      message: response.message ?? null
    }
  }
}
