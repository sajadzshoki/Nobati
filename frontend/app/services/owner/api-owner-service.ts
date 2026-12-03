import type {
  CreateBusinessInput,
  OwnedBusiness,
  OwnerBookingFilter,
  OwnerBookingItem,
  OwnerDashboard,
  UpdateBusinessInput
} from '~/types/owner'
import type { EntityId, Paginated } from '~/types/common'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { OwnerService } from './owner-service'

/**
 * پیاده‌سازی واقعی فضای کاری صاحب کسب‌وکار — روی AdonisJS.
 */
export class ApiOwnerService implements OwnerService {
  constructor(private readonly http: ApiHttpClient) {}

  async listOwnedBusinesses(): Promise<OwnedBusiness[]> {
    return this.http.request<OwnedBusiness[]>('/owner/businesses')
  }

  async getOwnedBusiness(businessId: EntityId): Promise<OwnedBusiness> {
    return this.http.request<OwnedBusiness>(`/owner/businesses/${businessId}`)
  }

  async getDashboard(businessId: EntityId): Promise<OwnerDashboard> {
    return this.http.request<OwnerDashboard>(`/owner/businesses/${businessId}/dashboard`)
  }

  async createBusiness(input: CreateBusinessInput): Promise<OwnedBusiness> {
    return this.http.request<OwnedBusiness>('/owner/businesses', {
      method: 'POST',
      body: input
    })
  }

  async updateBusiness(businessId: EntityId, input: UpdateBusinessInput): Promise<OwnedBusiness> {
    return this.http.request<OwnedBusiness>(`/owner/businesses/${businessId}`, {
      method: 'PATCH',
      body: input
    })
  }

  async listBookings(
    businessId: EntityId,
    filter: OwnerBookingFilter = {}
  ): Promise<Paginated<OwnerBookingItem>> {
    return this.http.request<Paginated<OwnerBookingItem>>(`/owner/businesses/${businessId}/bookings`, {
      query: {
        ...(filter.status && filter.status !== 'all' ? { status: filter.status } : {}),
        ...(filter.date ? { date: filter.date } : {}),
        ...(filter.employeeId ? { employeeId: filter.employeeId } : {}),
        ...(filter.q?.trim() ? { q: filter.q.trim() } : {}),
        ...(filter.page ? { page: filter.page } : {}),
        ...(filter.perPage ? { perPage: filter.perPage } : {})
      }
    })
  }

  async confirmBooking(businessId: EntityId, bookingId: EntityId): Promise<OwnerBookingItem> {
    return this.http.request<OwnerBookingItem>(
      `/owner/businesses/${businessId}/bookings/${bookingId}/confirm`,
      { method: 'POST' }
    )
  }

  async cancelBooking(
    businessId: EntityId,
    bookingId: EntityId,
    reason?: string
  ): Promise<OwnerBookingItem> {
    return this.http.request<OwnerBookingItem>(
      `/owner/businesses/${businessId}/bookings/${bookingId}/cancel`,
      { method: 'POST', body: reason ? { reason } : {} }
    )
  }

  async completeBooking(businessId: EntityId, bookingId: EntityId): Promise<OwnerBookingItem> {
    return this.http.request<OwnerBookingItem>(
      `/owner/businesses/${businessId}/bookings/${bookingId}/complete`,
      { method: 'POST' }
    )
  }

  async markNoShowBooking(businessId: EntityId, bookingId: EntityId): Promise<OwnerBookingItem> {
    return this.http.request<OwnerBookingItem>(
      `/owner/businesses/${businessId}/bookings/${bookingId}/no-show`,
      { method: 'POST' }
    )
  }
}
