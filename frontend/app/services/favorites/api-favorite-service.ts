import type { EntityId } from '~/types/common'
import type { SavedBusiness } from '~/types/saved'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { FavoriteService } from './favorite-service'

/**
 * پیاده‌سازی واقعی «نشان‌شده‌ها» — روی AdonisJS.
 *   GET /favorites · GET /favorites/:id · POST /favorites/:id/toggle
 */
export class ApiFavoriteService implements FavoriteService {
  constructor(private readonly http: ApiHttpClient) {}

  async listMine(): Promise<SavedBusiness[]> {
    return this.http.request<SavedBusiness[]>('/favorites')
  }

  async toggle(businessId: EntityId): Promise<boolean> {
    return this.http.request<boolean>(`/favorites/${businessId}/toggle`, { method: 'POST' })
  }

  async isSaved(businessId: EntityId): Promise<boolean> {
    return this.http.request<boolean>(`/favorites/${businessId}`)
  }
}
