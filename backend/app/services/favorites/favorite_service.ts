import Favorite from '#models/favorite'
import Business from '#models/business'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { toBusinessDto } from '#transformers/domain_transformers'
import ActivityService from '#services/analytics/activity_service'

export default class FavoriteService {
  /**
   * Saved businesses, newest first. Keeps history: a business that later
   * became suspended/soft-deleted still shows here (the user did save it),
   * it just no longer appears in `listMine`/discovery for *new* saves.
   */
  async listMine(userId: string) {
    const rows = await Favorite.query().where('user_id', userId).orderBy('created_at', 'desc')
    if (rows.length === 0) return []

    const businessIds = [...new Set(rows.map((r) => r.businessId))]
    const businesses = await Business.query().whereIn('id', businessIds)
    const byId = new Map(businesses.map((b) => [b.id, b]))

    const out: Array<{ business: ReturnType<typeof toBusinessDto>; savedAt: string }> = []
    for (const row of rows) {
      const business = byId.get(row.businessId)
      // Hard-deleted from the DB entirely (never happens via our soft-delete
      // flows, but defends against manual cleanup) — drop silently.
      if (!business) continue
      out.push({ business: toBusinessDto(business), savedAt: row.createdAt.toISO()! })
    }
    return out
  }

  async isSaved(userId: string, businessId: string): Promise<boolean> {
    const existing = await Favorite.query()
      .where('user_id', userId)
      .where('business_id', businessId)
      .first()
    return existing !== null
  }

  /** Idempotent: already-saved businesses just return `true` again. */
  async add(userId: string, businessId: string): Promise<boolean> {
    const existing = await Favorite.query()
      .where('user_id', userId)
      .where('business_id', businessId)
      .first()
    if (existing) return true

    const business = await Business.query()
      .where('id', businessId)
      .where('status', 'active')
      .whereNull('deleted_at')
      .first()
    if (!business) {
      throw AppException.notFound('چنین کسب‌وکاری برای نشان‌کردن پیدا نشد.')
    }

    await Favorite.create({ id: newId(), userId, businessId })
    await ActivityService.recordSafe({
      userId,
      eventType: 'favorite.added',
      entityType: 'business',
      entityId: businessId,
    })
    return true
  }

  /** Idempotent: removing an already-absent favorite is not an error. */
  async remove(userId: string, businessId: string): Promise<boolean> {
    await Favorite.query().where('user_id', userId).where('business_id', businessId).delete()
    await ActivityService.recordSafe({
      userId,
      eventType: 'favorite.removed',
      entityType: 'business',
      entityId: businessId,
    })
    return false
  }

  async toggle(userId: string, businessId: string): Promise<boolean> {
    const existing = await Favorite.query()
      .where('user_id', userId)
      .where('business_id', businessId)
      .first()
    if (existing) {
      await existing.delete()
      await ActivityService.recordSafe({
        userId,
        eventType: 'favorite.removed',
        entityType: 'business',
        entityId: businessId,
      })
      return false
    }
    return this.add(userId, businessId)
  }
}
