import { DateTime } from 'luxon'
import Business from '#models/business'
import BusinessCategory from '#models/business_category'
import Service from '#models/service'
import Employee from '#models/employee'
import Booking from '#models/booking'
import User from '#models/user'
import { newId } from '#utils/id'
import AppException from '#exceptions/app_exception'
import availabilityConfig from '#config/availability'
import bookingConfig from '#config/booking'
import { toOwnedBusinessDto, toCategoryDto } from '#transformers/domain_transformers'
import { assertOwnedBusiness } from '#services/owner/owner_access'

type OwnerBusinessMetrics = {
  todayCount: number
  upcomingCount: number
  pendingCount: number
  serviceCount: number
  employeeCount: number
}

export default class OwnerService {
  async listOwnedBusinesses(userId: string) {
    const businesses = await Business.query()
      .where('owner_user_id', userId)
      .whereNull('deleted_at')
      .orderBy('name', 'asc')

    const categories = await this.categoriesById(businesses.map((b) => b.categoryId))
    const now = DateTime.now()
    const out = []
    for (const business of businesses) {
      out.push(await this.summaryOf(business, categories, now))
    }
    return out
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

  /**
   * Temporary (O4): a business created this way starts `pending_review` and
   * is not bookable until a human/ops flow verifies it. No slug/name
   * uniqueness UI exists yet, so we just append a short ulid suffix.
   */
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

    const business = await Business.create({
      id: newId(),
      slug: this.uniqueSlug(name),
      name,
      categoryId: category.id,
      description: input.description?.trim() ?? '',
      phone: input.phone?.trim() || null,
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
    })

    return this.summaryOf(business, new Map([[category.id, category]]), DateTime.now())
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
    const rows = await Booking.query()
      .where('business_id', business.id)
      .where('start_at', '>=', dayStart.toUTC().toISO()!)
      .where('start_at', '<', dayEnd.toUTC().toISO()!)
      .whereNotIn('status', ['cancelled', 'no_show'])
      .where('end_at', '>', now.toUTC().toISO()!)
      .orderBy('start_at', 'asc')
    return rows
  }

  /** Pending/confirmed bookings from now on, nearest first. */
  private async upcomingBookings(business: Business, now: DateTime): Promise<Booking[]> {
    const rows = await Booking.query()
      .where('business_id', business.id)
      .where('start_at', '>=', now.toUTC().toISO()!)
      .whereIn('status', ['pending', 'confirmed'])
      .orderBy('start_at', 'asc')
    return rows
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
        start: b.startAt.toISO()!,
        end: b.endAt.toISO()!,
        status: b.status,
        customerName,
        serviceName: b.serviceNameSnapshot,
        employeeName: b.employeeId ? b.employeeNameSnapshot : null,
        price: b.priceToman,
        ...(b.notes ? { notes: b.notes } : {}),
      }
    })
  }
}
