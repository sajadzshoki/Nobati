import { DateTime } from 'luxon'
import Payment, { type PaymentStatus } from '#models/payment'
import Booking from '#models/booking'
import Business from '#models/business'
import User from '#models/user'
import { paginateQuery, type PaginationInput } from '#utils/pagination'

export interface AdminPaymentListFilter extends PaginationInput {
  q?: string
  status?: PaymentStatus
  userId?: string
  businessId?: string
  dateFrom?: string
  dateTo?: string
}

export default class AdminPaymentsService {
  async list(filter: AdminPaymentListFilter = {}) {
    const q = Payment.query().orderBy('created_at', 'desc')
    if (filter.status) q.where('status', filter.status)
    if (filter.userId) q.where('user_id', filter.userId)
    if (filter.businessId) {
      const bookings = await Booking.query().where('business_id', filter.businessId).select('id')
      const bIds = bookings.map((b) => b.id)
      if (bIds.length === 0) {
        return {
          items: [],
          meta: {
            total: 0,
            page: 1,
            perPage: filter.perPage ? Number(filter.perPage) : 25,
            lastPage: 1,
          },
        }
      }
      q.whereIn('booking_id', bIds)
    }
    if (filter.dateFrom) {
      const dt = DateTime.fromISO(filter.dateFrom, { zone: 'Asia/Tehran' })
      if (dt.isValid) q.where('created_at', '>=', dt.startOf('day').toUTC().toISO()!)
    }
    if (filter.dateTo) {
      const dt = DateTime.fromISO(filter.dateTo, { zone: 'Asia/Tehran' })
      if (dt.isValid) q.where('created_at', '<=', dt.endOf('day').toUTC().toISO()!)
    }
    if (filter.q?.trim()) {
      const needle = `%${filter.q.trim()}%`
      const users = await User.query()
        .where((sub) => {
          sub
            .whereILike('phone', needle)
            .orWhereILike('first_name', needle)
            .orWhereILike('last_name', needle)
        })
        .select('id')
      const uIds = users.map((u) => u.id)
      q.where((sub) => {
        sub.whereILike('id', needle).orWhereILike('ref_id', needle)
        if (uIds.length) sub.orWhereIn('user_id', uIds)
      })
    }

    const result = await paginateQuery(q, filter)
    const userIds = [...new Set(result.items.map((p) => p.userId))]
    const bookingIds = [...new Set(result.items.map((p) => p.bookingId))]
    const [users, bookings] = await Promise.all([
      userIds.length ? User.query().whereIn('id', userIds) : [],
      bookingIds.length ? Booking.query().whereIn('id', bookingIds) : [],
    ])
    const bizIds = [...new Set(bookings.map((b) => b.businessId))]
    const businesses = bizIds.length ? await Business.query().whereIn('id', bizIds) : []

    const userMap = new Map(users.map((u) => [u.id, u]))
    const bookingMap = new Map(bookings.map((b) => [b.id, b]))
    const bizMap = new Map(businesses.map((b) => [b.id, b.name]))

    return {
      items: result.items.map((p) => {
        const u = userMap.get(p.userId)
        const b = bookingMap.get(p.bookingId)
        return {
          id: p.id,
          bookingId: p.bookingId,
          userId: p.userId,
          userName: u
            ? [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.phone
            : 'کاربر',
          userPhone: u?.phone ?? null,
          businessId: b?.businessId ?? null,
          businessName: b ? (bizMap.get(b.businessId) ?? 'کسب‌وکار') : null,
          serviceName: b?.serviceNameSnapshot ?? null,
          amount: p.amountToman,
          status: p.status,
          refId: p.refId,
          paidAt: p.paidAt?.toISO() ?? null,
          createdAt: p.createdAt.toISO(),
        }
      }),
      meta: result.meta,
    }
  }
}
