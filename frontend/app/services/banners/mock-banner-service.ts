import type { Banner, CreateBannerInput, UpdateBannerInput } from '~/types/banner'
import type { EntityId } from '~/types/common'
import {
  createMockBanner,
  deleteMockBanner,
  listMockBanners,
  updateMockBanner
} from '~/services/mocks/banner-state'
import { ServiceError } from '~/utils/errors'
import type { AuthService } from '~/services/auth/auth-service'
import type { BannerService } from './banner-service'

export class MockBannerService implements BannerService {
  constructor(private readonly auth: AuthService) {}

  private async assertAdmin(): Promise<void> {
    const session = await this.auth.getCurrentSession()
    if (!session) throw ServiceError.unauthorized()
    if (!session.user.isSystemAdmin) {
      throw ServiceError.forbidden('دسترسی ادمین سیستم برای این حساب فعال نیست.')
    }
  }

  async listActive(): Promise<Banner[]> {
    await delay(100)
    return listMockBanners(true)
  }

  async listAll(): Promise<Banner[]> {
    await this.assertAdmin()
    await delay(120)
    return listMockBanners(false)
  }

  async create(input: CreateBannerInput): Promise<Banner> {
    await this.assertAdmin()
    await delay(180)
    return createMockBanner(input)
  }

  async update(id: EntityId, input: UpdateBannerInput): Promise<Banner> {
    await this.assertAdmin()
    await delay(150)
    return updateMockBanner(id, input)
  }

  async remove(id: EntityId): Promise<void> {
    await this.assertAdmin()
    await delay(150)
    deleteMockBanner(id)
  }
}
