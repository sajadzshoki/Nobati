import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Review, { type ReviewStatus } from '#models/review'
import Business from '#models/business'
import User from '#models/user'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export default class ReviewService {
  async listForBusiness(businessId: string) {
    const rows = await Review.query()
      .where('business_id', businessId)
      .where('status', 'approved')
      .orderBy('created_at', 'desc')
      .limit(50)
    return this.enrich(rows)
  }

  async createForBusiness(
    userId: string,
    businessId: string,
    input: { rating: number; comment: string; bookingId?: string | null }
  ) {
    const biz = await Business.query().where('id', businessId).whereNull('deleted_at').first()
    if (!biz) throw AppException.notFound('کسب‌وکار پیدا نشد.')

    const rating = Math.round(input.rating)
    if (rating < 1 || rating > 5) {
      throw AppException.validation('امتیاز باید بین ۱ تا ۵ باشد.', 'rating')
    }

    const review = await Review.create({
      id: newId(),
      businessId: biz.id,
      userId,
      bookingId: input.bookingId ?? null,
      rating,
      comment: input.comment.trim(),
      status: 'pending',
      moderatedByUserId: null,
      moderatedAt: null,
    })

    const [enriched] = await this.enrich([review])
    return enriched!
  }

  async listAdmin(filter: PaginationInput & { status?: ReviewStatus; businessId?: string } = {}) {
    const q = Review.query().orderBy('created_at', 'desc')
    if (filter.status) q.where('status', filter.status)
    if (filter.businessId) q.where('business_id', filter.businessId)
    const result = await paginateQuery(q, filter)
    return {
      items: await this.enrich(result.items),
      meta: result.meta,
    }
  }

  async moderate(
    actorUserId: string,
    reviewId: string,
    decision: 'approved' | 'rejected',
    ctx?: AuditRequestContext
  ) {
    const review = await db.transaction(async (trx) => {
      const row = await Review.query({ client: trx }).where('id', reviewId).forUpdate().first()
      if (!row) throw AppException.notFound('نظر پیدا نشد.')

      const beforeState = { status: row.status }
      row.status = decision
      row.moderatedByUserId = actorUserId
      row.moderatedAt = DateTime.now()
      await row.save()

      const agg = await Review.query({ client: trx })
        .where('business_id', row.businessId)
        .where('status', 'approved')
        .count('* as total')
        .avg('rating as avgRating')
      const count = Number(agg[0]?.$extras.total ?? agg[0]?.$extras.count ?? 0)
      const avg = count > 0 ? Number(Number(agg[0]?.$extras.avgRating ?? 0).toFixed(2)) : 0

      await Business.query({ client: trx })
        .where('id', row.businessId)
        .update({ ratingCount: count, ratingAverage: avg })

      await AuditLogger.record(
        {
          actorUserId,
          action: `admin.review.${decision}`,
          targetType: 'review',
          targetId: row.id,
          beforeState,
          afterState: { status: row.status },
          ...ctx,
        },
        trx
      )
      return row
    })

    const [enriched] = await this.enrich([review])
    return enriched!
  }

  private async enrich(rows: Review[]) {
    if (rows.length === 0) return []
    const userIds = [...new Set(rows.map((r) => r.userId))]
    const bizIds = [...new Set(rows.map((r) => r.businessId))]
    const [users, businesses] = await Promise.all([
      User.query().whereIn('id', userIds),
      Business.query().whereIn('id', bizIds),
    ])
    const userMap = new Map(users.map((u) => [u.id, u]))
    const bizMap = new Map(businesses.map((b) => [b.id, b.name]))

    return rows.map((r) => {
      const u = userMap.get(r.userId)
      const authorName = u
        ? [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || 'کاربر نوبتی'
        : 'کاربر نوبتی'
      return {
        id: r.id,
        businessId: r.businessId,
        businessName: bizMap.get(r.businessId) ?? 'کسب‌وکار',
        userId: r.userId,
        authorName,
        authorAvatarUrl: u?.avatarUrl ?? null,
        bookingId: r.bookingId,
        rating: r.rating,
        comment: r.comment,
        status: r.status,
        moderatedAt: r.moderatedAt?.toISO() ?? null,
        createdAt: r.createdAt.toISO(),
      }
    })
  }
}
