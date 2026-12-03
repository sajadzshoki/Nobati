import type { EntityId } from '~/types/common'
import type { ManagedService, ServiceInput, ServiceStatus } from '~/types/service'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { ServiceManagementService } from './service-management-service'

/**
 * پیاده‌سازی واقعی مدیریت سرویس‌ها — روی AdonisJS.
 *   CRUD کامل زیر `/owner/businesses/:businessId/services` (`docs/API-IMPLEMENTATION.md`).
 */
export class ApiServiceManagementService implements ServiceManagementService {
  constructor(private readonly http: ApiHttpClient) {}

  list(businessId: EntityId): Promise<ManagedService[]> {
    return this.http.request<ManagedService[]>(`/owner/businesses/${businessId}/services`)
  }

  get(businessId: EntityId, serviceId: EntityId): Promise<ManagedService> {
    return this.http.request<ManagedService>(`/owner/businesses/${businessId}/services/${serviceId}`)
  }

  create(businessId: EntityId, input: ServiceInput): Promise<ManagedService> {
    return this.http.request<ManagedService>(`/owner/businesses/${businessId}/services`, {
      method: 'POST',
      body: input
    })
  }

  update(businessId: EntityId, serviceId: EntityId, input: ServiceInput): Promise<ManagedService> {
    return this.http.request<ManagedService>(`/owner/businesses/${businessId}/services/${serviceId}`, {
      method: 'PATCH',
      body: input
    })
  }

  setStatus(businessId: EntityId, serviceId: EntityId, status: ServiceStatus): Promise<ManagedService> {
    return this.http.request<ManagedService>(
      `/owner/businesses/${businessId}/services/${serviceId}/status`,
      { method: 'PATCH', body: { status } }
    )
  }

  remove(businessId: EntityId, serviceId: EntityId): Promise<void> {
    return this.http.request<undefined>(`/owner/businesses/${businessId}/services/${serviceId}`, {
      method: 'DELETE'
    })
  }

  /** در حالت api کش محلی‌ای وجود ندارد — این ابزار فقط برای mock معنا داشت. */
  async resetLocalChanges(): Promise<void> {}
}
