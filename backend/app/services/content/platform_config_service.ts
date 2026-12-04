import { DateTime } from 'luxon'
import Banner, { type BannerPlacement } from '#models/banner'
import PlatformSetting from '#models/platform_setting'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export const ALLOWED_SETTING_KEYS = [
  'cancel_min_minutes_default',
  'booking_horizon_days_default',
  'maintenance_mode',
  'support_phone',
  'reviews_auto_approve',
] as const

export default class PlatformConfigService {
  async listActiveBanners(placement?: BannerPlacement) {
    const now = DateTime.now().toUTC().toISO()!
    const q = Banner.query()
      .where('is_active', true)
      .where((sub) => {
        sub.whereNull('starts_at').orWhere('starts_at', '<=', now)
      })
      .where((sub) => {
        sub.whereNull('ends_at').orWhere('ends_at', '>=', now)
      })
      .orderByRaw('sort_order ASC NULLS LAST, created_at ASC')
    if (placement) q.where('placement', placement)
    const rows = await q
    return rows.map((b) => this.serializeBanner(b))
  }

  async listAllBanners() {
    const rows = await Banner.query().orderByRaw('sort_order ASC NULLS LAST, created_at DESC')
    return rows.map((b) => this.serializeBanner(b))
  }

  async createBanner(
    actorUserId: string,
    input: {
      title?: string | null
      subtitle?: string | null
      imageUrl?: string | null
      linkUrl?: string | null
      placement?: BannerPlacement
      sortOrder?: number | null
      isActive?: boolean
    },
    ctx?: AuditRequestContext
  ) {
    const created = await Banner.create({
      id: newId(),
      title: input.title?.trim() || null,
      subtitle: input.subtitle?.trim() || null,
      imageUrl: input.imageUrl?.trim() || null,
      linkUrl: input.linkUrl?.trim() || null,
      placement: input.placement ?? 'home_top',
      sortOrder: input.sortOrder ?? null,
      isActive: input.isActive ?? true,
      startsAt: null,
      endsAt: null,
    })

    await AuditLogger.record({
      actorUserId,
      action: 'admin.banner.create',
      targetType: 'banner',
      targetId: created.id,
      afterState: this.serializeBanner(created),
      ...ctx,
    })
    return this.serializeBanner(created)
  }

  async updateBanner(
    actorUserId: string,
    id: string,
    input: Partial<{
      title: string | null
      subtitle: string | null
      imageUrl: string | null
      linkUrl: string | null
      placement: BannerPlacement
      sortOrder: number | null
      isActive: boolean
    }>,
    ctx?: AuditRequestContext
  ) {
    const banner = await Banner.find(id)
    if (!banner) throw AppException.notFound('بنر پیدا نشد.')
    const beforeState = this.serializeBanner(banner)

    if (input.title !== undefined) banner.title = input.title?.trim() || null
    if (input.subtitle !== undefined) banner.subtitle = input.subtitle?.trim() || null
    if (input.imageUrl !== undefined) banner.imageUrl = input.imageUrl?.trim() || null
    if (input.linkUrl !== undefined) banner.linkUrl = input.linkUrl?.trim() || null
    if (input.placement !== undefined) banner.placement = input.placement
    if (input.sortOrder !== undefined) banner.sortOrder = input.sortOrder ?? null
    if (input.isActive !== undefined) banner.isActive = input.isActive

    await banner.save()
    await AuditLogger.record({
      actorUserId,
      action: 'admin.banner.update',
      targetType: 'banner',
      targetId: banner.id,
      beforeState,
      afterState: this.serializeBanner(banner),
      ...ctx,
    })
    return this.serializeBanner(banner)
  }

  async deleteBanner(actorUserId: string, id: string, ctx?: AuditRequestContext) {
    const banner = await Banner.find(id)
    if (!banner) throw AppException.notFound('بنر پیدا نشد.')
    await banner.delete()
    await AuditLogger.record({
      actorUserId,
      action: 'admin.banner.delete',
      targetType: 'banner',
      targetId: id,
      ...ctx,
    })
    return { deleted: true as const, id }
  }

  async listSettings() {
    const rows = await PlatformSetting.query().orderBy('key', 'asc')
    return rows.map((s) => ({
      key: s.key,
      value: s.valueJson,
      description: s.description,
      updatedByUserId: s.updatedByUserId,
      updatedAt: s.updatedAt.toISO(),
    }))
  }

  async upsertSetting(
    actorUserId: string,
    input: { key: string; value: unknown; description?: string | null },
    ctx?: AuditRequestContext
  ) {
    if (!(ALLOWED_SETTING_KEYS as readonly string[]).includes(input.key)) {
      throw AppException.validation('کلید تنظیمات مجاز نیست.', 'key')
    }

    let setting = await PlatformSetting.find(input.key)
    const beforeState = setting ? { value: setting.valueJson } : null
    if (!setting) {
      setting = new PlatformSetting()
      setting.key = input.key
    }
    setting.valueJson = input.value
    if (input.description !== undefined) setting.description = input.description
    setting.updatedByUserId = actorUserId
    await setting.save()

    await AuditLogger.record({
      actorUserId,
      action: 'admin.setting.upsert',
      targetType: 'platform_setting',
      targetId: setting.key,
      beforeState,
      afterState: { value: setting.valueJson },
      ...ctx,
    })

    return {
      key: setting.key,
      value: setting.valueJson,
      description: setting.description,
      updatedByUserId: setting.updatedByUserId,
      updatedAt: setting.updatedAt.toISO(),
    }
  }

  serializeBanner(b: Banner) {
    return {
      id: b.id,
      title: b.title ?? undefined,
      subtitle: b.subtitle,
      image: b.imageUrl ?? '',
      imageUrl: b.imageUrl,
      link: b.linkUrl ?? undefined,
      linkUrl: b.linkUrl,
      placement: b.placement,
      order: b.sortOrder ?? undefined,
      sortOrder: b.sortOrder ?? undefined,
      active: Boolean(b.isActive),
      isActive: Boolean(b.isActive),
      createdAt: b.createdAt.toISO(),
      updatedAt: b.updatedAt?.toISO() ?? undefined,
    }
  }
}
