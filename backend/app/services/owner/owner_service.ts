import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Business, { type BusinessPaymentMode } from '#models/business'
import BusinessCategory from '#models/business_category'
import BusinessMember from '#models/business_member'
import Service from '#models/service'
import Employee from '#models/employee'
import Booking from '#models/booking'
import BookingEvent from '#models/booking_event'
import Payment from '#models/payment'
import PaymentEvent from '#models/payment_event'
import User from '#models/user'
import { newId } from '#utils/id'
import AppException from '#exceptions/app_exception'
import availabilityConfig from '#config/availability'
import bookingConfig from '#config/booking'
import { toOwnedBusinessDto, toCategoryDto } from '#transformers/domain_transformers'
import { assertOwnedBusiness } from '#services/owner/owner_access'
import { normalizeIranianMobile } from '#utils/phone'
import ActivityService from '#services/analytics/activity_service'

type OwnerBusinessMetrics = {
  todayCount: number
  upcomingCount: number
  pendingCount: number
  serviceCount: number
  employeeCount: number
}

export type OwnerBookingListFilter = {
  status?: string
  date?: string
  employeeId?: string
  q?: string
  page?: number
  perPage?: number
}

export type UpdateBusinessInput = {
  name?: string
  categoryId?: string
  description?: string
  city?: string
  district?: string
  street?: string | null
  phone?: string | null
  cancelMinMinutesBeforeStart?: number | null
  concurrentCapacity?: number
  paymentMode?: BusinessPaymentMode
  timezone?: string
}

export default class OwnerService {
  async listOwnedBusinesses(userId: string) {
    const memberBizRows = await BusinessMember.query()
      .where('user_id', userId)
      .where('role', 'owner')
      .select('business_id')
    const memberBusinessIds = memberBizRows.map((m) => m.businessId)

    const businesses = await Business.query()
      .whereNull('deleted_at')
      .where((q) => {
        q.where('owner_user_id', userId)
        if (memberBusinessIds.length > 0) {
          q.orWhereIn('id', memberBusinessIds)
        }
      })
      .orderBy('name', 'asc')

    if (businesses.length === 0) return []

    const businessIds = businesses.map((b) => b.id)
    const categories = await this.categoriesById(businesses.map((b) => b.categoryId))
    const now = DateTime.now()
    const metricsMap = await this.batchedMetrics(businesses, businessIds, now)

    return businesses.map((business) => ({
      business: toOwnedBusinessDto(business),
      category: categories.has(business.categoryId)
        ? toCategoryDto(categories.get(business.categoryId)!)
        : null,
      metrics: metricsMap.get(business.id) ?? {
        todayCount: 0,
        upcomingCount: 0,
        pendingCount: 0,
        serviceCount: 0,
        employeeCount: 0,
      },
    }))
  }

  async getOwnedBusiness(userId: string, businessId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const categories = await this.categoriesById([business.categoryId])
    return this.summaryOf(business, categories, DateTime.now())
  }

  async getDashboard(userId: string, businessId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const category = await BusinessCategory.find(business.categoryId)
    const now = DateTime.now()

    const today = await this.todayBookings(business, now)
    const upcoming = await this.upcomingBookings(business, now)
    const metrics = await this.metricsFromLists(business, today, upcoming)
    const todayItems = await this.toItems(today)
    const nextItems = await this.toItems(upcoming.slice(0, 1))

    return {
      businessId: business.id,
      business: toOwnedBusinessDto(business),
      category: category ? toCategoryDto(category) : null,
      metrics,
      today: todayItems,
      next: nextItems[0] ?? null,
      generatedAt: now.toISO()!,
    }
  }

  async createBusiness(
    userId: string,
    input: {
      name: string
      categoryId: string
      description?: string
      city?: string
      district?: string
      phone?: string
    }
  ) {
    const name = input.name?.trim()
    if (!name) {
      throw AppException.validation('نام کسب‌وکار را وارد کنید.', 'name')
    }
    if (!input.categoryId) {
      throw AppException.validation('دسته‌بندی را انتخاب کنید.', 'categoryId')
    }
    const category = await BusinessCategory.find(input.categoryId)
    if (!category) {
      throw AppException.validation('دسته‌بندی نامعتبر است.', 'categoryId')
    }

    const phone = input.phone?.trim()
      ? (normalizeIranianMobile(input.phone) ?? input.phone.trim())
      : null

    const business = await db.transaction(async (trx) => {
      const created = await Business.create(
        {
          id: newId(),
          slug: this.uniqueSlug(name),
          name,
          categoryId: category.id,
          description: input.description?.trim() ?? '',
          phone,
          city: input.city?.trim() ?? '',
          district: input.district?.trim() ?? '',
          street: null,
          geoLat: null,
          geoLng: null,
          coverImageUrl: null,
          logoUrl: null,
          gallery: [],
          ratingAverage: '0',
          ratingCount: 0,
          isVerified: false,
          status: 'pending_review',
          ownerUserId: userId,
          timezone: availabilityConfig.defaultTimezone,
          concurrentCapacity: bookingConfig.defaultConcurrentCapacity,
          paymentMode: bookingConfig.defaultPaymentMode,
          cancelMinMinutesBeforeStart: null,
          isFeatured: false,
          isPopular: false,
          deletedAt: null,
        },
        { client: trx }
      )

      await BusinessMember.create(
        {
          id: newId(),
          businessId: created.id,
          userId,
          role: 'owner',
          employeeId: null,
        },
        { client: trx }
      )

      await ActivityService.recordSafe(
        {
          userId,
          eventType: 'business.registered',
          entityType: 'business',
          entityId: created.id,
          metadata: { categoryId: category.id },
        },
        trx
      )

      return created
    })

    return this.summaryOf(business, new Map([[category.id, category]]), DateTime.now())
  }

  async updateBusiness(userId: string, businessId: string, input: UpdateBusinessInput) {
    const business = await assertOwnedBusiness(userId, businessId)

    if (input.name !== undefined) {
      const name = input.name.trim()
      if (!name || name.length < 2) {
        throw AppException.validation('نام کسب‌وکار باید دست‌کم ۲ حرف باشد.', 'name')
      }
      business.name = name
    }

    if (input.categoryId !== undefined) {
      const category = await BusinessCategory.find(input.categoryId)
      if (!category) {
        throw AppException.validation('دسته‌بندی نامعتبر است.', 'categoryId')
      }
      business.categoryId = category.id
    }

    if (input.description !== undefined) {
      business.description = input.description.trim()
    }
    if (input.city !== undefined) {
      business.city = input.city.trim()
    }
    if (input.district !== undefined) {
      business.district = input.district.trim()
    }
    if (input.street !== undefined) {
      business.street = input.street?.trim() || null
    }
    if (input.phone !== undefined) {
      const raw = input.phone?.trim() || ''
      if (!raw) {
        business.phone = null
      } else {
        business.phone = normalizeIranianMobile(raw) ?? raw
      }
    }
    if (input.cancelMinMinutesBeforeStart !== undefined) {
      const val = input.cancelMinMinutesBeforeStart
      if (val !== null && (!Number.isInteger(val) || val < 0 || val > 10080)) {
        throw AppException.validation(
          'مهلت لغو نوبت باید عددی بین ۰ تا ۱۰۰۸۰ دقیقه باشد.',
          'cancelMinMinutesBeforeStart'
        )
      }
      business.cancelMinMinutesBeforeStart = val
    }
    if (input.concurrentCapacity !== undefined) {
      if (
        !Number.isInteger(input.concurrentCapacity) ||
        input.concurrentCapacity < 1 ||
        input.concurrentCapacity > 50
      ) {
        throw AppException.validation(
          'ظرفیت هم‌زمان باید عددی بین ۱ تا ۵۰ باشد.',
          'concurrentCapacity'
        )
      }
      business.concurrentCapacity = input.concurrentCapacity
    }
    if (input.paymentMode !== undefined) {
      if (input.paymentMode !== 'online_zarinpal' && input.paymentMode !== 'at_venue') {
        throw AppException.validation('روش پرداخت نامعتبر است.', 'paymentMode')
      }
      business.paymentMode = input.paymentMode
    }
    if (input.timezone !== undefined) {
      const tz = input.timezone.trim()
      if (!tz || !DateTime.local().setZone(tz).isValid) {
        throw AppException.validation('منطقهٔ زمانی نامعتبر است.', 'timezone')
      }
      business.timezone = tz
    }

    await business.save()
    const categories = await this.categoriesById([business.categoryId])
    return this.summaryOf(business, categories, DateTime.now())
  }

  /* ─────────────────────────── owner booking management ─────────────────────────── */

  async listBookings(userId: string, businessId: string, filter: OwnerBookingListFilter = {}) {
    const business = await assertOwnedBusiness(userId, businessId)
    const page = Math.max(1, Number(filter.page) || 1)
    const perPage = Math.min(100, Math.max(1, Number(filter.perPage) || 25))

    const q = Booking.query().where('business_id', business.id)
    if (filter.status && filter.status !== 'all') {
      q.where('status', filter.status)
    }
    if (filter.employeeId) {
      q.where('employee_id', filter.employeeId)
    }
    if (filter.date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(filter.date)) {
        throw AppException.validation('فرمت تاریخ باید YYYY-MM-DD باشد.', 'date')
      }
      const dayStart = DateTime.fromISO(`${filter.date}T00:00:00`, { zone: business.timezone })
      if (!dayStart.isValid) {
        throw AppException.validation('تاریخ نامعتبر است.', 'date')
      }
      const dayEnd = dayStart.plus({ days: 1 })
      q.where('start_at', '>=', dayStart.toUTC().toISO()!)
      q.where('start_at', '<', dayEnd.toUTC().toISO()!)
    }
    if (filter.q?.trim()) {
      const term = `%${filter.q.trim()}%`
      const matchingUsers = await User.query()
        .where((b) => {
          b.whereILike('first_name', term)
            .orWhereILike('last_name', term)
            .orWhereILike('phone', term)
        })
        .select('id')
      const matchingUserIds = matchingUsers.map((u) => u.id)
      q.where((b) => {
        b.whereILike('service_name_snapshot', term).orWhereILike('employee_name_snapshot', term)
        if (matchingUserIds.length > 0) {
          b.orWhereIn('customer_id', matchingUserIds)
        }
      })
    }

    const paginated = await q.orderBy('start_at', 'desc').paginate(page, perPage)
    const items = await this.toItems(paginated.all())
    return {
      items,
      total: paginated.total,
      page: paginated.currentPage,
      perPage: paginated.perPage,
    }
  }

  async confirmBooking(userId: string, businessId: string, bookingId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const updated = await db.transaction(async (trx) => {
      const booking = await Booking.query({ client: trx })
        .where('id', bookingId)
        .where('business_id', business.id)
        .forUpdate()
        .first()
      if (!booking) throw AppException.notFound('این نوبت یافت نشد.')
      if (booking.status !== 'pending') {
        throw AppException.conflict(
          'INVALID_STATUS',
          'فقط نوبت‌های در انتظار تأیید را می‌توان تأیید کرد.'
        )
      }
      booking.status = 'confirmed'
      booking.holdExpiresAt = null
      await booking.save()
      await BookingEvent.create(
        {
          id: newId(),
          bookingId: booking.id,
          eventType: 'confirmed_by_owner',
          actorUserId: userId,
          payload: {},
        },
        { client: trx }
      )
      await ActivityService.recordSafe(
        {
          userId,
          eventType: 'booking.confirmed',
          entityType: 'booking',
          entityId: booking.id,
          metadata: { by: 'owner', businessId: business.id },
        },
        trx
      )
      return booking
    })
    const [item] = await this.toItems([updated])
    return item
  }

  async cancelBooking(userId: string, businessId: string, bookingId: string, reason?: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const updated = await db.transaction(async (trx) => {
      const booking = await Booking.query({ client: trx })
        .where('id', bookingId)
        .where('business_id', business.id)
        .forUpdate()
        .first()
      if (!booking) throw AppException.notFound('این نوبت یافت نشد.')
      if (booking.status === 'cancelled') {
        throw AppException.conflict('ALREADY_CANCELLED', 'این نوبت قبلاً لغو شده است.')
      }
      if (!(bookingConfig.cancellableStatuses as readonly string[]).includes(booking.status)) {
        throw AppException.conflict('INVALID_STATUS', 'این نوبت قابل لغو نیست.')
      }

      booking.status = 'cancelled'
      booking.cancelledBy = 'business'
      booking.cancellationReason = reason?.trim() || null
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
            reason: 'owner_cancelled',
            cancelledAt: DateTime.now().toISO(),
          }
          await paid.save()
          await PaymentEvent.create(
            {
              id: newId(),
              paymentId: paid.id,
              eventType: 'needs_refund',
              idempotencyKey: `needs_refund:owner_cancel:${paid.id}`,
              payload: { reason: 'owner_cancelled', actorUserId: userId },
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
          eventType: 'cancelled_by_owner',
          actorUserId: userId,
          payload: { reason: booking.cancellationReason },
        },
        { client: trx }
      )
      await ActivityService.recordSafe(
        {
          userId,
          eventType: 'booking.cancelled',
          entityType: 'booking',
          entityId: booking.id,
          metadata: { by: 'owner', businessId: business.id },
        },
        trx
      )
      return booking
    })
    const [item] = await this.toItems([updated])
    return item
  }

  async completeBooking(userId: string, businessId: string, bookingId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const updated = await db.transaction(async (trx) => {
      const booking = await Booking.query({ client: trx })
        .where('id', bookingId)
        .where('business_id', business.id)
        .forUpdate()
        .first()
      if (!booking) throw AppException.notFound('این نوبت یافت نشد.')
      if (booking.status !== 'confirmed') {
        throw AppException.conflict(
          'INVALID_STATUS',
          'فقط نوبت‌های تأییدشده را می‌توان تکمیل‌شده ثبت کرد.'
        )
      }
      booking.status = 'completed'
      await booking.save()
      await BookingEvent.create(
        {
          id: newId(),
          bookingId: booking.id,
          eventType: 'completed_by_owner',
          actorUserId: userId,
          payload: {},
        },
        { client: trx }
      )
      await ActivityService.recordSafe(
        {
          userId,
          eventType: 'booking.completed',
          entityType: 'booking',
          entityId: booking.id,
          metadata: { by: 'owner', businessId: business.id },
        },
        trx
      )
      return booking
    })
    const [item] = await this.toItems([updated])
    return item
  }

  async markNoShowBooking(userId: string, businessId: string, bookingId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const updated = await db.transaction(async (trx) => {
      const booking = await Booking.query({ client: trx })
        .where('id', bookingId)
        .where('business_id', business.id)
        .forUpdate()
        .first()
      if (!booking) throw AppException.notFound('این نوبت یافت نشد.')
      if (booking.status !== 'confirmed') {
        throw AppException.conflict(
          'INVALID_STATUS',
          'فقط نوبت‌های تأییدشده را می‌توان غیبت ثبت کرد.'
        )
      }
      booking.status = 'no_show'
      await booking.save()
      await BookingEvent.create(
        {
          id: newId(),
          bookingId: booking.id,
          eventType: 'no_show_by_owner',
          actorUserId: userId,
          payload: {},
        },
        { client: trx }
      )
      await ActivityService.recordSafe(
        {
          userId,
          eventType: 'booking.no_show',
          entityType: 'booking',
          entityId: booking.id,
          metadata: { by: 'owner', businessId: business.id },
        },
        trx
      )
      return booking
    })
    const [item] = await this.toItems([updated])
    return item
  }

  /* ─────────────────────────── internals ─────────────────────────── */

  private uniqueSlug(name: string): string {
    const base =
      name
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'biz'
    const suffix = newId().toLowerCase().slice(-8)
    return `${base}-${suffix}`
  }

  private async categoriesById(ids: string[]) {
    const unique = [...new Set(ids)]
    if (unique.length === 0) return new Map<string, BusinessCategory>()
    const rows = await BusinessCategory.query().whereIn('id', unique)
    return new Map(rows.map((c) => [c.id, c]))
  }

  private async batchedMetrics(
    businesses: Business[],
    businessIds: string[],
    now: DateTime
  ): Promise<Map<string, OwnerBusinessMetrics>> {
    const nowUtc = now.toUTC().toISO()!
    const serviceCounts = await db
      .from('services')
      .whereIn('business_id', businessIds)
      .where('status', 'active')
      .whereNull('deleted_at')
      .groupBy('business_id')
      .select('business_id')
      .count('* as total')
    const employeeCounts = await db
      .from('employees')
      .whereIn('business_id', businessIds)
      .where('status', 'active')
      .whereNull('deleted_at')
      .groupBy('business_id')
      .select('business_id')
      .count('* as total')

    const liveUpcomingRows = await Booking.query()
      .whereIn('business_id', businessIds)
      .whereIn('status', ['pending', 'confirmed'])
      .where('end_at', '>', nowUtc)
      .select('id', 'business_id', 'start_at', 'end_at', 'status')

    const serviceByBiz = new Map(serviceCounts.map((r) => [r.business_id, Number(r.total ?? 0)]))
    const employeeByBiz = new Map(employeeCounts.map((r) => [r.business_id, Number(r.total ?? 0)]))

    const bookingsByBiz = new Map<string, typeof liveUpcomingRows>()
    for (const row of liveUpcomingRows) {
      const list = bookingsByBiz.get(row.businessId) ?? []
      list.push(row)
      bookingsByBiz.set(row.businessId, list)
    }

    const out = new Map<string, OwnerBusinessMetrics>()
    for (const business of businesses) {
      const dayStart = now.setZone(business.timezone).startOf('day')
      const dayEnd = dayStart.plus({ days: 1 })
      const rows = bookingsByBiz.get(business.id) ?? []
      let todayCount = 0
      let upcomingCount = 0
      let pendingCount = 0
      for (const b of rows) {
        if (b.startAt >= dayStart && b.startAt < dayEnd) todayCount++
        if (b.startAt >= now) {
          upcomingCount++
          if (b.status === 'pending') pendingCount++
        }
      }
      out.set(business.id, {
        todayCount,
        upcomingCount,
        pendingCount,
        serviceCount: serviceByBiz.get(business.id) ?? 0,
        employeeCount: employeeByBiz.get(business.id) ?? 0,
      })
    }
    return out
  }

  private async summaryOf(
    business: Business,
    categories: Map<string, BusinessCategory>,
    now: DateTime
  ) {
    const today = await this.todayBookings(business, now)
    const upcoming = await this.upcomingBookings(business, now)
    return {
      business: toOwnedBusinessDto(business),
      category: categories.has(business.categoryId)
        ? toCategoryDto(categories.get(business.categoryId)!)
        : null,
      metrics: await this.metricsFromLists(business, today, upcoming),
    }
  }

  /** Live bookings starting today (business-local), not finished yet. */
  private async todayBookings(business: Business, now: DateTime): Promise<Booking[]> {
    const dayStart = now.setZone(business.timezone).startOf('day')
    const dayEnd = dayStart.plus({ days: 1 })
    return Booking.query()
      .where('business_id', business.id)
      .where('start_at', '>=', dayStart.toUTC().toISO()!)
      .where('start_at', '<', dayEnd.toUTC().toISO()!)
      .whereNotIn('status', ['cancelled', 'no_show'])
      .where('end_at', '>', now.toUTC().toISO()!)
      .orderBy('start_at', 'asc')
  }

  /** Pending/confirmed bookings from now on, nearest first. */
  private async upcomingBookings(business: Business, now: DateTime): Promise<Booking[]> {
    return Booking.query()
      .where('business_id', business.id)
      .where('start_at', '>=', now.toUTC().toISO()!)
      .whereIn('status', ['pending', 'confirmed'])
      .orderBy('start_at', 'asc')
  }

  private async metricsFromLists(
    business: Business,
    today: Booking[],
    upcoming: Booking[]
  ): Promise<OwnerBusinessMetrics> {
    const serviceCountRow = await Service.query()
      .where('business_id', business.id)
      .where('status', 'active')
      .whereNull('deleted_at')
      .count('* as total')
    const employeeCountRow = await Employee.query()
      .where('business_id', business.id)
      .where('status', 'active')
      .whereNull('deleted_at')
      .count('* as total')

    return {
      todayCount: today.length,
      upcomingCount: upcoming.length,
      pendingCount: upcoming.filter((b) => b.status === 'pending').length,
      serviceCount: Number(serviceCountRow[0].$extras.total ?? 0),
      employeeCount: Number(employeeCountRow[0].$extras.total ?? 0),
    }
  }

  private async toItems(bookings: Booking[]) {
    if (bookings.length === 0) return []
    const customerIds = [...new Set(bookings.map((b) => b.customerId))]
    const customers = await User.query().whereIn('id', customerIds)
    const byId = new Map(customers.map((u) => [u.id, u]))

    return bookings.map((b) => {
      const customer = byId.get(b.customerId)
      const customerName =
        [customer?.firstName, customer?.lastName].filter(Boolean).join(' ').trim() || 'کاربر نوبتی'
      return {
        id: b.id,
        businessId: b.businessId,
        customerId: b.customerId,
        customerName,
        customerPhone: customer?.phone ?? null,
        serviceId: b.serviceId,
        employeeId: b.employeeId,
        start: b.startAt.toISO()!,
        end: b.endAt.toISO()!,
        status: b.status,
        paymentStatus: b.paymentStatus,
        serviceName: b.serviceNameSnapshot,
        employeeName: b.employeeId ? b.employeeNameSnapshot : null,
        price: b.priceToman,
        ...(b.notes ? { notes: b.notes } : {}),
        ...(b.cancelledBy ? { cancelledBy: b.cancelledBy } : {}),
        ...(b.cancellationReason ? { cancelReason: b.cancellationReason } : {}),
        createdAt: b.createdAt.toISO()!,
      }
    })
  }
}
