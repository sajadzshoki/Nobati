import type { ApiHttpClient } from '~/services/api/http-client'
import type { BannerItem, BannerPlacement } from '~/types/wave6'

export interface BannerService {
  listActive(placement?: BannerPlacement): Promise<BannerItem[]>
}

export class ApiBannerService implements BannerService {
  constructor(private readonly http: ApiHttpClient) {}

  async listActive(placement?: BannerPlacement): Promise<BannerItem[]> {
    return this.http.request<BannerItem[]>('/banners', {
      query: placement ? { placement } : undefined
    })
  }
}

export class MockBannerService implements BannerService {
  async listActive(placement?: BannerPlacement): Promise<BannerItem[]> {
    await delay(80)
    const items: BannerItem[] = [
      {
        id: 'banner_1',
        title: 'رزرو آنلاین بدون معطلی در نوبتی',
        subtitle: 'اولین نوبت خود را با تخفیف خوش‌آمدگویی NOBATI10 ثبت کنید',
        imageUrl: null,
        linkUrl: '/search',
        placement: 'home_top',
        sortOrder: 0,
        isActive: true,
        createdAt: new Date().toISOString()
      }
    ]
    return placement ? items.filter(b => b.placement === placement) : items
  }
}
