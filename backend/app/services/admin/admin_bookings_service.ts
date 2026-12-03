import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Booking, { type BookingPaymentStatus, type BookingStatus } from '#models/booking'
import BookingEvent from '#models/booking_event'
import Business from '#models/business'
import Payment from '#models/payment'
import PaymentEvent from '#models/payment_event'
import User from '#models/user'
import AppException from '#exceptions/app_exception'
import bookingConfig from '#config/booking'
import { newId } from '#utils/id'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export interface AdminBookingListFilter extends PaginationInput {
  q?: string
  status?: BookingStatus
  paymentStatus?: BookingPaymentStatus
  businessId?: string
  employeeId?: string
  customerId?: string
  dateFrom?: string
  dateTo?: string
  conflictsOnly?: boolean
}

export default class AdminBookingsService {
  async list(filter: AdminBookingListFilter = {}) {
    const q = Booking.query().orderBy('start_at', 'desc')
    if (filter.status) q.where('status', filter.status)
    if (filter.paymentStatus) q.where('payment_status', filter.paymentStatus)
    if (filter.businessId) q.where('business_id', filter.businessId)
    if (filter.employeeId) q.where('employee_id', filter.employeeId)
    if (filter.customerId) q.where('customer_id', filter.customerId)
    if (filter.dateFrom) {
      const dt = DateTime.fromISO(filter.dateFrom, { zone: 'Asia/Tehran' })
      if (dt.isValid) q.where('start_at', '>=', dt.startOf('day').toUTC().toISO()!)
    }
    if (filter.dateTo) {
      const dt = DateTime.fromISO(filter.dateTo, { zone: 'Asia/Tehran' })
      if (dt.isValid) q.where('start_at', '<=', dt.endOf('day').toUTC().toISO()!)
    }

    if (filter.q?.trim()) {
      const needle = `%${filter.q.trim()}%`
      const [matchedUsers, matchedBusinesses] = await Promise.all([
        User.query()
          .where((sub) => {
            sub
              .whereILike('phone', needle)
              .orWhereILike('first_name', needle)
              .orWhereILike('last_name', needle)
          })
          .select('id'),
        Business.query().whereILike('name', needle).select('id'),
      ])
      const uIds = matchedUsers.map((u) => u.id)
      const bIds = matchedBusinesses.map((b) => b.id)
      q.where((sub) => {
        sub.whereILike('service_name_snapshot', needle).orWhereILike('id', needle)
        if (uIds.length) sub.orWhereIn('customer_id', uIds)
        if (bIds.length) sub.orWhereIn('business_id', bIds)
      })
    }

    if (filter.conflictsOnly) {
      const conflictIds = await this.findAllConflictingBookingIds()
      if (conflictIds.size === 0) {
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
      q.whereIn('id', [...conflictIds])
    }

    const result = await paginateQuery(q, filter)
    const items = await this.enrichBookings(result.items)
    return { items, meta: result.meta }
  }

  async get(bookingId: string) {
    const booking = await Booking.find(bookingId)
    if (!booking) throw AppException.notFound('نوبت پیدا نشد.')

    const [enriched] = await this.enrichBookings([booking])
    const [events, payments, conflictIds] = await Promise.all([
      BookingEvent.query().where('booking_id', booking.id).orderBy('created_at', 'asc'),
      Payment.query().where('booking_id', booking.id).orderBy('created_at', 'desc'),
      this.conflictingIdsForBooking(booking),
    ])

    return {
      ...enriched!,
      conflictingBookingIds: conflictIds,
      events: events.map((e) => ({
        id: e.id,
        eventType: e.eventType,
        actorUserId: e.actorUserId,
        payload: e.payload,
        createdAt: e.createdAt.toISO(),
      })),
      payments: payments.map((p) => ({
        id: p.id,
        amount: p.amountToman,
        status: p.status,
        refId: p.refId,
        paidAt: p.paidAt?.toISO() ?? null,
        createdAt: p.createdAt.toISO(),
      })),
    }
  }

  async cancel(actorUserId: string, bookingId: string, reason?: string, ctx?: AuditRequestContext) {
    await db.transaction(async (trx) => {
      const booking = await Booking.query({ client: trx })
        .where('id', bookingId)
        .forUpdate()
        .first()
      if (!booking) throw AppException.notFound('نوبت پیدا نشد.')
      if (booking.status === 'cancelled') {
        throw AppException.conflict('ALREADY_CANCELLED', 'این نوبت قبلاً لغو شده است.')
      }
      if (!(bookingConfig.cancellableStatuses as readonly string[]).includes(booking.status)) {
        throw AppException.conflict('INVALID_STATUS', 'این نوبت قابل لغو نیست.')
      }

      const beforeState = { status: booking.status, paymentStatus: booking.paymentStatus }
      booking.status = 'cancelled'
      booking.cancelledBy = 'business'
      booking.cancellationReason = reason?.trim() || 'لغو توسط مدیر سیستم'
      booking.holdExpiresAt = null

      if (booking.paymentStatus === 'paid') {
        booking.paymentStatus = 'needs_refund'
        const paid = await Payment.query({ client: trx })
          .where('booking_id', booking.id)
          .where('status', 'paid')
          .forUpdate()
          .first()
        if (paid) {
          paid.status = 'needs_refund'
          paid.metadata = {
            ...((paid.metadata as object) ?? {}),
            reason: 'admin_cancelled',
            cancelledAt: DateTime.now().toISO(),
          }
          await paid.save()
          await PaymentEvent.create(
            {
              id: newId(),
              paymentId: paid.id,
              eventType: 'needs_refund',
              idempotencyKey: `needs_refund:admin_cancel:${paid.id}`,
              payload: { reason: 'admin_cancelled', actorUserId },
            },
            { client: trx }
          )
        }
      } else if (booking.paymentStatus === 'pending') {
        booking.paymentStatus = 'unpaid'
        await Payment.query({ client: trx })
          .where('booking_id', booking.id)
          .whereIn('status', ['initiated', 'redirecting'])
          .update({ status: 'cancelled' })
      }

      await booking.save()
      await BookingEvent.create(
        {
          id: newId(),
          bookingId: booking.id,
          eventType: 'cancelled_by_admin',
          actorUserId,
          payload: { reason: booking.cancellationReason },
        },
        { client: trx }
      )

      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.booking.cancel',
          targetType: 'booking',
          targetId: booking.id,
          payload: { reason: booking.cancellationReason },
          beforeState,
          afterState: { status: booking.status, paymentStatus: booking.paymentStatus },
          ...ctx,
        },
        trx
      )
    })

    return this.get(bookingId)
  }

  async reschedule(
    actorUserId: string,
    bookingId: string,
    newStart: string,
    newEnd: string,
    ctx?: AuditRequestContext
  ) {
    const startAt = DateTime.fromISO(newStart, { setZone: true })
    const endAt = DateTime.fromISO(newEnd, { setZone: true })
    if (!startAt.isValid || !endAt.isValid || endAt <= startAt) {
      throw AppException.validation('بازهٔ زمانی جدید نامعتبر است.', 'start')
    }

    await db.transaction(async (trx) => {
      const existing = await Booking.query({ client: trx }).where('id', bookingId).first()
      if (!existing) throw AppException.notFound('نوبت پیدا نشد.')

      const business = await Business.query({ client: trx })
        .where('id', existing.businessId)
        .forUpdate()
        .firstOrFail()

      const booking = await Booking.query({ client: trx })
        .where('id', bookingId)
        .forUpdate()
        .firstOrFail()

      if (!(bookingConfig.reschedulableStatuses as readonly string[]).includes(booking.status)) {
        throw AppException.conflict('NOT_RESCHEDULABLE', 'این نوبت قابل جابه‌جایی نیست.')
      }

      await trx.rawQuery('SELECT pg_advisory_xact_lock(hashtext(?))', [
        `${booking.businessId}:${booking.resourceKey}:${startAt.toFormat('yyyy-MM-dd')}`,
      ])

      const overlapping = await Booking.query({ client: trx })
        .where('business_id', booking.businessId)
        .where('resource_key', booking.resourceKey)
        .whereIn('status', [...bookingConfig.liveStatuses])
        .whereNot('id', booking.id)
        .where('start_at', '<', endAt.toISO()!)
        .where('end_at', '>', startAt.toISO()!)
        .forUpdate()

      const capacity = booking.employeeId ? 1 : Math.max(1, business.concurrentCapacity)
      if (overlapping.length >= capacity) {
        throw AppException.conflict(
          'SLOT_UNAVAILABLE',
          'بازهٔ انتخاب‌شده با نوبت دیگری تداخل دارد.'
        )
      }

      const beforeState = {
        startAt: booking.startAt.toUTC().toISO(),
        endAt: booking.endAt.toUTC().toISO(),
      }

      booking.startAt = startAt
      booking.endAt = endAt
      await booking.save()

      await BookingEvent.create(
        {
          id: newId(),
          bookingId: booking.id,
          eventType: 'rescheduled_by_admin',
          actorUserId,
          payload: { newStart, newEnd },
        },
        { client: trx }
      )

      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.booking.reschedule',
          targetType: 'booking',
          targetId: booking.id,
          beforeState,
          afterState: {
            startAt: booking.startAt.toUTC().toISO(),
            endAt: booking.endAt.toUTC().toISO(),
          },
          ...ctx,
        },
        trx
      )
    })

    return this.get(bookingId)
  }

  private async enrichBookings(rows: Booking[]) {
    if (rows.length === 0) return []

    const customerIds = [...new Set(rows.map((b) => b.customerId))]
    const businessIds = [...new Set(rows.map((b) => b.businessId))]
    const [customers, businesses, conflictSet] = await Promise.all([
      User.query().whereIn('id', customerIds),
      Business.query().whereIn('id', businessIds),
      this.findConflictingIdsForSubset(rows),
    ])

    const customerMap = new Map(customers.map((u) => [u.id, u]))
    const businessMap = new Map(businesses.map((b) => [b.id, b]))

    return rows.map((b) => {
      const c = customerMap.get(b.customerId)
      const biz = businessMap.get(b.businessId)
      return {
        id: b.id,
        customerId: b.customerId,
        customerName: c
          ? [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.phone
          : 'مشتری',
        customerPhone: c?.phone ?? null,
        businessId: b.businessId,
        businessName: biz?.name ?? 'کسب‌وکار',
        serviceId: b.serviceId,
        serviceName: b.serviceNameSnapshot,
        employeeId: b.employeeId,
        employeeName: b.employeeNameSnapshot,
        resourceKey: b.resourceKey,
        start: b.startAt.toUTC().toISO()!,
        end: b.endAt.toUTC().toISO()!,
        status: b.status,
        paymentStatus: b.paymentStatus,
        price: b.priceToman,
        notes: b.notes,
        cancelledBy: b.cancelledBy,
        cancelReason: b.cancellationReason,
        hasConflict: conflictSet.has(b.id),
        createdAt: b.createdAt.toISO(),
      }
    })
  }

  private async conflictingIdsForBooking(booking: Booking): Promise<string[]> {
    if (!(bookingConfig.liveStatuses as readonly string[]).includes(booking.status)) return []
    const overlapping = await Booking.query()
      .where('business_id', booking.businessId)
      .where('resource_key', booking.resourceKey)
      .whereIn('status', [...bookingConfig.liveStatuses])
      .whereNot('id', booking.id)
      .where('start_at', '<', booking.endAt.toISO()!)
      .where('end_at', '>', booking.startAt.toISO()!)
      .select('id')
    return overlapping.map((o) => o.id)
  }

  private async findConflictingIdsForSubset(rows: Booking[]): Promise<Set<string>> {
    const live = rows.filter((b) =>
      (bookingConfig.liveStatuses as readonly string[]).includes(b.status)
    )
    if (live.length === 0) return new Set()
    const bizIds = [...new Set(live.map((b) => b.businessId))]
    const allLive = await Booking.query()
      .whereIn('business_id', bizIds)
      .whereIn('status', [...bookingConfig.liveStatuses])
      .select('id', 'businessId', 'resourceKey', 'startAt', 'endAt')

    const byBucket = new Map<string, Booking[]>()
    for (const row of allLive) {
      const key = `${row.businessId}:${row.resourceKey}`
      const arr = byBucket.get(key) ?? []
      arr.push(row)
      byBucket.set(key, arr)
    }

    const conflicts = new Set<string>()
    for (const b of live) {
      const peers = byBucket.get(`${b.businessId}:${b.resourceKey}`) ?? []
      const hasOverlap = peers.some(
        (p) =>
          p.id !== b.id &&
          p.startAt.toMillis() < b.endAt.toMillis() &&
          p.endAt.toMillis() > b.startAt.toMillis()
      )
      if (hasOverlap) conflicts.add(b.id)
    }
    return conflicts
  }

  private async findAllConflictingBookingIds(): Promise<Set<string>> {
    const allLive = await Booking.query()
      .whereIn('status', [...bookingConfig.liveStatuses])
      .select('id', 'businessId', 'resourceKey', 'startAt', 'endAt')
      .orderBy('start_at', 'asc')

    const byBucket = new Map<string, Booking[]>()
    for (const row of allLive) {
      const key = `${row.businessId}:${row.resourceKey}`
      const arr = byBucket.get(key) ?? []
      arr.push(row)
      byBucket.set(key, arr)
    }

    const conflicts = new Set<string>()
    for (const peers of byBucket.values()) {
      for (let i = 0; i < peers.length; i++) {
        const a = peers[i]!
        for (let j = i + 1; j < peers.length; j++) {
          const b = peers[j]!
          if (b.startAt.toMillis() >= a.endAt.toMillis()) break
          conflicts.add(a.id)
          conflicts.add(b.id)
        }
      }
    }
    return conflicts
  }
}
