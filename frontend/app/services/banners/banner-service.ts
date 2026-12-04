import type { Banner, CreateBannerInput, UpdateBannerInput } from '~/types/banner'
import type { EntityId } from '~/types/common'

/**
 * سرویس مدیریت و نمایش بنرهای صفحهٔ خانه.
 *   - `listActive`: بنرهای فعال و مرتب‌شده برای کاروسل صفحهٔ خانه (عمومی)
 *   - `listAll` / `create` / `update` / `remove`: عملیات پنل ادمین
 */
export interface BannerService {
  listActive(): Promise<Banner[]>
  listAll(): Promise<Banner[]>
  create(input: CreateBannerInput): Promise<Banner>
  update(id: EntityId, input: UpdateBannerInput): Promise<Banner>
  remove(id: EntityId): Promise<void>
}
