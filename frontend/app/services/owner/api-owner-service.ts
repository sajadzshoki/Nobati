import type { OwnedBusiness, OwnerDashboard } from '~/types/owner'
import type { EntityId } from '~/types/common'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { OwnerService } from './owner-service'

/**
 * پیاده‌سازی واقعی فضای کاری صاحب کسب‌وکار — روی AdonisJS.
 *   GET /owner/businesses · GET /owner/businesses/:id · GET /owner/businesses/:id/dashboard
 * مالکیت (۴۰۳/۴۰۴) سمت سرور بررسی می‌شود؛ اینجا فقط HTTP.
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
}
