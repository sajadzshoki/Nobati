import type { Banner, CreateBannerInput, UpdateBannerInput } from '~/types/banner'
import type { EntityId } from '~/types/common'
import type { BannerPlacement } from '~/types/wave6'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { BannerService } from './banner-service'

interface RawBannerDto {
  id: EntityId
  image?: string | null
  imageUrl?: string | null
  active?: boolean
  isActive?: boolean
  title?: string | null
  link?: string | null
  linkUrl?: string | null
  order?: number | null
  sortOrder?: number | null
  createdAt?: string
  updatedAt?: string
}

function normalizeBanner(dto: RawBannerDto): Banner {
  const image = (dto.image ?? dto.imageUrl ?? '').trim()
  const active = dto.active ?? Boolean(dto.isActive)
  const title = dto.title?.trim() || undefined
  const link = (dto.link ?? dto.linkUrl)?.trim() || undefined
  const orderVal = dto.order ?? dto.sortOrder
  const order = typeof orderVal === 'number' && Number.isFinite(orderVal) ? orderVal : undefined

  return {
    id: dto.id,
    image,
    active,
    ...(title ? { title } : {}),
    ...(link ? { link } : {}),
    ...(order !== undefined ? { order } : {}),
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt
  }
}

export class ApiBannerService implements BannerService {
  constructor(private readonly http: ApiHttpClient) {}

  async listActive(placement?: BannerPlacement): Promise<Banner[]> {
    const rows = await this.http.request<RawBannerDto[] | { items?: RawBannerDto[] }>('/banners', {
      query: placement ? { placement } : undefined
    })
    const list = Array.isArray(rows) ? rows : (Array.isArray(rows?.items) ? rows.items : [])
    return list.map(normalizeBanner).filter(b => Boolean(b.image))
  }

  async listAll(): Promise<Banner[]> {
    const rows = await this.http.request<RawBannerDto[] | { items?: RawBannerDto[] }>('/admin/banners')
    const list = Array.isArray(rows) ? rows : (Array.isArray(rows?.items) ? rows.items : [])
    return list.map(normalizeBanner)
  }

  async create(input: CreateBannerInput): Promise<Banner> {
    const row = await this.http.request<RawBannerDto>('/admin/banners', {
      method: 'POST',
      body: input
    })
    return normalizeBanner(row)
  }

  async update(id: EntityId, input: UpdateBannerInput): Promise<Banner> {
    const row = await this.http.request<RawBannerDto>(`/admin/banners/${id}`, {
      method: 'PATCH',
      body: input
    })
    return normalizeBanner(row)
  }

  async remove(id: EntityId): Promise<void> {
    await this.http.request(`/admin/banners/${id}`, {
      method: 'DELETE'
    })
  }
}
