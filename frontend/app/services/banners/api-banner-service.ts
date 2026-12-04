import type { Banner, CreateBannerInput, UpdateBannerInput } from '~/types/banner'
import type { EntityId } from '~/types/common'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { BannerService } from './banner-service'

export class ApiBannerService implements BannerService {
  constructor(private readonly http: ApiHttpClient) {}

  async listActive(): Promise<Banner[]> {
    return this.http.request<Banner[]>('/banners')
  }

  async listAll(): Promise<Banner[]> {
    return this.http.request<Banner[]>('/admin/banners')
  }

  async create(input: CreateBannerInput): Promise<Banner> {
    return this.http.request<Banner>('/admin/banners', {
      method: 'POST',
      body: input
    })
  }

  async update(id: EntityId, input: UpdateBannerInput): Promise<Banner> {
    return this.http.request<Banner>(`/admin/banners/${id}`, {
      method: 'PATCH',
      body: input
    })
  }

  async remove(id: EntityId): Promise<void> {
    await this.http.request(`/admin/banners/${id}`, {
      method: 'DELETE'
    })
  }
}
