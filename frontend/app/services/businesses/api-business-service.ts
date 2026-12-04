import type { Business, BusinessCategory, BusinessWithDistance } from '~/types/business'
import type { EntityId, Paginated } from '~/types/common'
import type { BookableEmployee } from '~/types/employee'
import type { BookableService } from '~/types/service'
import type { BookingEmployeeSnapshot, BookingServiceSnapshot } from '~/types/booking'
import { ServiceError } from '~/utils/errors'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { BusinessListQuery, BusinessService, NearbyQuery } from './business-service'

/**
 * پیاده‌سازی واقعی کشف کسب‌وکارها — روی AdonisJS.
 * تقریباً یک پوستهٔ نازک: DTOهای بک‌اند از قبل شکل دامنهٔ فرانت را دارند
 * (`docs/API-IMPLEMENTATION.md` → «کشف»).
 */
export class ApiBusinessService implements BusinessService {
  constructor(private readonly http: ApiHttpClient) {}

  async list(query: BusinessListQuery = {}): Promise<Paginated<Business>> {
    return this.http.request<Paginated<Business>>('/businesses', {
      query: {
        search: query.search,
        categoryId: query.categoryId,
        ...(query.minRating !== undefined && query.minRating !== null ? { minRating: query.minRating } : {}),
        ...(query.sort && query.sort !== 'relevance' ? { sort: query.sort } : {}),
        page: query.page,
        perPage: query.perPage
      }
    })
  }

  async getById(id: EntityId): Promise<Business | null> {
    try {
      return await this.http.request<Business>(`/businesses/${id}`)
    }
    catch (error) {
      if (error instanceof ServiceError && error.code === 'NOT_FOUND') return null
      throw error
    }
  }

  async listCategories(): Promise<BusinessCategory[]> {
    return this.http.request<BusinessCategory[]>('/categories')
  }

  async listFeatured(): Promise<Business[]> {
    return this.http.request<Business[]>('/businesses/featured')
  }

  async listPopular(): Promise<Business[]> {
    return this.http.request<Business[]>('/businesses/popular')
  }

  async listNearby(query: NearbyQuery = {}): Promise<BusinessWithDistance[]> {
    return this.http.request<BusinessWithDistance[]>('/businesses/nearby', {
      query: {
        ...(query.lat !== undefined ? { lat: query.lat } : {}),
        ...(query.lng !== undefined ? { lng: query.lng } : {})
      }
    })
  }

  async listServices(businessId: EntityId): Promise<BookableService[]> {
    return this.http.request<BookableService[]>(`/businesses/${businessId}/services`)
  }

  async getServiceForHistory(serviceId: EntityId): Promise<BookingServiceSnapshot | null> {
    const response = await this.http.request<BookingServiceSnapshot | null>(
      `/services/${serviceId}/history-snapshot`
    )
    return response ?? null
  }

  async listEmployees(businessId: EntityId): Promise<BookableEmployee[]> {
    return this.http.request<BookableEmployee[]>(`/businesses/${businessId}/employees`)
  }

  async getEmployeeForHistory(employeeId: EntityId): Promise<BookingEmployeeSnapshot | null> {
    const response = await this.http.request<BookingEmployeeSnapshot | null>(
      `/employees/${employeeId}/history-snapshot`
    )
    return response ?? null
  }
}
