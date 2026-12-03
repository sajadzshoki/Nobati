import type { Booking } from '~/types/booking'
import type {
  CreateBusinessInput,
  OwnedBusiness,
  OwnerBookingFilter,
  OwnerBookingItem,
  OwnerBusinessMetrics,
  OwnerDashboard,
  UpdateBusinessInput
} from '~/types/owner'
import type { Business, BusinessCategory } from '~/types/business'
import type { EntityId, Paginated } from '~/types/common'
import type { AuthService } from '~/services/auth/auth-service'
import { MOCK_BUSINESSES, MOCK_CATEGORIES } from '~/services/mocks/businesses'
import {
  persistCreatedMockBusiness,
  persistMockBusinessPatch,
  resolveMockBusinesses
} from '~/services/mocks/owner-business-state'
import { resolveBookingServiceSnapshot, resolveBusinessServices } from '~/services/mocks/service-state'
import { resolveBusinessEmployees, resolveBookingEmployeeSnapshot, resolveEmployee } from '~/services/mocks/employee-state'
import { allMockBookings, findMockBooking } from '~/services/mocks/bookings'
import { persistBookingPatch } from '~/services/mocks/booking-state'
import { mockCustomerName } from '~/services/mocks/customers'
import { employeeDisplayName } from '~/types/employee'
import { ServiceError } from '~/utils/errors'
import { requireOwnerUserId, resolveOwnedBusiness } from './owner-access'
import type { OwnerService } from './owner-service'

export class MockOwnerService implements OwnerService {
  constructor(private readonly auth: AuthService) {}

  private async requireUserId(): Promise<EntityId> {
    return requireOwnerUserId(this.auth)
  }

  private dayBounds(now = new Date()): { from: number; to: number } {
    const from = new Date(now)
    from.setHours(0, 0, 0, 0)
    const to = new Date(from)
    to.setDate(to.getDate() + 1)
    return { from: from.getTime(), to: to.getTime() }
  }

  private bookingsOf(businessId: EntityId): Booking[] {
    return allMockBookings().filter(b => b.businessId === businessId)
  }

  private liveToday(businessId: EntityId, now: Date): Booking[] {
    const { from, to } = this.dayBounds(now)
    const nowMs = now.getTime()
    return this.bookingsOf(businessId)
      .filter((b) => {
        const start = new Date(b.start).getTime()
        if (start < from || start >= to) return false
        if (b.status === 'cancelled' || b.status === 'no_show') return false
        return new Date(b.end).getTime() > nowMs
      })
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
  }

  private upcoming(businessId: EntityId, now: Date): Booking[] {
    const nowMs = now.getTime()
    return this.bookingsOf(businessId)
      .filter(b => new Date(b.start).getTime() >= nowMs && (b.status === 'pending' || b.status === 'confirmed'))
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
  }

  private metricsOf(businessId: EntityId, now: Date): OwnerBusinessMetrics {
    const upcoming = this.upcoming(businessId, now)
    return {
      todayCount: this.liveToday(businessId, now).length,
      upcomingCount: upcoming.length,
      pendingCount: upcoming.filter(b => b.status === 'pending').length,
      serviceCount: resolveBusinessServices(businessId).filter(s => s.status === 'active').length,
      employeeCount: resolveBusinessEmployees(businessId).filter(e => e.status === 'active').length
    }
  }

  private summaryOf(business: Business, now: Date): OwnedBusiness {
    return {
      business,
      category: MOCK_CATEGORIES.find(c => c.id === business.categoryId) ?? null,
      metrics: this.metricsOf(business.id, now)
    }
  }

  private toItem(booking: Booking): OwnerBookingItem {
    const snapshot = resolveBookingServiceSnapshot(booking)
    const employee = booking.employeeId ? resolveEmployee(booking.employeeId) : undefined
    return {
      id: booking.id,
      businessId: booking.businessId,
      customerId: booking.customerId,
      serviceId: booking.serviceId,
      employeeId: booking.employeeId ?? null,
      start: booking.start,
      end: booking.end,
      status: booking.status,
      paymentStatus: booking.paymentStatus ?? 'unpaid',
      customerName: mockCustomerName(booking.customerId),
      serviceName: snapshot?.name ?? 'سرویس حذف‌شده',
      employeeName: !booking.employeeId
        ? null
        : (resolveBookingEmployeeSnapshot(booking)?.name
            ?? (employee ? employeeDisplayName(employee) : 'پرسنل حذف‌شده')),
      price: booking.price,
      notes: booking.notes,
      cancelledBy: booking.cancelledBy,
      cancelReason: booking.cancelReason,
      createdAt: booking.createdAt
    }
  }

  private async resolveOwned(businessId: EntityId): Promise<Business> {
    return resolveOwnedBusiness(this.auth, businessId)
  }

  async listOwnedBusinesses(): Promise<OwnedBusiness[]> {
    const flags = useMockFlags()
    await delay()
    if (flags.enabled.value && flags.forceError.value) throw ServiceError.network()

    const userId = await this.requireUserId()
    if (flags.enabled.value && flags.forceEmpty.value) return []

    return resolveMockBusinesses(MOCK_BUSINESSES)
      .filter(b => b.ownerUserId === userId)
      .map(b => this.summaryOf(b, new Date()))
      .sort((a, b) => a.business.name.localeCompare(b.business.name, 'fa'))
  }

  async getOwnedBusiness(businessId: EntityId): Promise<OwnedBusiness> {
    const flags = useMockFlags()
    await delay(200)
    if (flags.enabled.value && flags.forceError.value) throw ServiceError.network()

    return this.summaryOf(await this.resolveOwned(businessId), new Date())
  }

  async getDashboard(businessId: EntityId): Promise<OwnerDashboard> {
    const flags = useMockFlags()
    await delay()
    if (flags.enabled.value && flags.forceError.value) throw ServiceError.network()

    const now = new Date()
    const business = await this.resolveOwned(businessId)
    const category: BusinessCategory | null =
      MOCK_CATEGORIES.find(c => c.id === business.categoryId) ?? null
    const upcoming = this.upcoming(businessId, now)

    return {
      businessId,
      business,
      category,
      metrics: this.metricsOf(businessId, now),
      today: this.liveToday(businessId, now).map(b => this.toItem(b)),
      next: upcoming[0] ? this.toItem(upcoming[0]) : null,
      generatedAt: now.toISOString()
    }
  }

  async createBusiness(input: CreateBusinessInput): Promise<OwnedBusiness> {
    await delay(250)
    const userId = await this.requireUserId()
    const name = input.name?.trim()
    if (!name) throw ServiceError.validation('نام کسب‌وکار را وارد کنید.')
    const category = MOCK_CATEGORIES.find(c => c.id === input.categoryId)
    if (!category) throw ServiceError.validation('دسته‌بندی نامعتبر است.')

    const created: Business = {
      id: `biz_${Date.now().toString(36)}`,
      slug: `biz-${Date.now().toString(36)}`,
      name,
      categoryId: category.id,
      description: input.description?.trim() ?? '',
      phone: input.phone?.trim() || undefined,
      address: {
        city: input.city?.trim() ?? '',
        district: input.district?.trim() ?? ''
      },
      coverImageUrl: null,
      logoUrl: null,
      gallery: [],
      rating: { average: 0, count: 0 },
      isVerified: false,
      status: 'pending_review',
      ownerUserId: userId,
      timezone: 'Asia/Tehran',
      concurrentCapacity: 1,
      paymentMode: 'online_zarinpal',
      cancelMinMinutesBeforeStart: null,
      createdAt: new Date().toISOString()
    }
    persistCreatedMockBusiness(created)
    return this.summaryOf(created, new Date())
  }

  async updateBusiness(businessId: EntityId, input: UpdateBusinessInput): Promise<OwnedBusiness> {
    await delay(250)
    await this.resolveOwned(businessId)
    if (input.name !== undefined && input.name.trim().length < 2) {
      throw ServiceError.validation('نام کسب‌وکار باید دست‌کم ۲ حرف باشد.')
    }
    persistMockBusinessPatch(businessId, input)
    const updated = await this.resolveOwned(businessId)
    return this.summaryOf(updated, new Date())
  }

  async listBookings(
    businessId: EntityId,
    filter: OwnerBookingFilter = {}
  ): Promise<Paginated<OwnerBookingItem>> {
    await delay(200)
    await this.resolveOwned(businessId)

    let items = this.bookingsOf(businessId).map(b => this.toItem(b))
    if (filter.status && filter.status !== 'all') {
      items = items.filter(b => b.status === filter.status)
    }
    if (filter.employeeId) {
      items = items.filter(b => b.employeeId === filter.employeeId)
    }
    if (filter.date) {
      items = items.filter(b => b.start.slice(0, 10) === filter.date)
    }
    if (filter.q?.trim()) {
      const term = filter.q.trim().toLowerCase()
      items = items.filter(b =>
        b.customerName.toLowerCase().includes(term)
        || b.serviceName.toLowerCase().includes(term)
        || (b.employeeName?.toLowerCase().includes(term) ?? false)
      )
    }

    items.sort((a, b) => new Date(b.start).getTime() - new Date(a.start).getTime())
    const page = Math.max(1, filter.page ?? 1)
    const perPage = Math.min(100, Math.max(1, filter.perPage ?? 25))
    const start = (page - 1) * perPage
    return {
      items: items.slice(start, start + perPage),
      total: items.length,
      page,
      perPage
    }
  }

  async confirmBooking(businessId: EntityId, bookingId: EntityId): Promise<OwnerBookingItem> {
    await delay(200)
    await this.resolveOwned(businessId)
    const row = findMockBooking(bookingId)
    if (!row || row.businessId !== businessId) throw ServiceError.notFound('این نوبت یافت نشد.')
    if (row.status !== 'pending') {
      throw ServiceError.conflict('فقط نوبت‌های در انتظار تأیید را می‌توان تأیید کرد.')
    }
    persistBookingPatch(bookingId, { status: 'confirmed' })
    return this.toItem(findMockBooking(bookingId)!)
  }

  async cancelBooking(
    businessId: EntityId,
    bookingId: EntityId,
    reason?: string
  ): Promise<OwnerBookingItem> {
    await delay(200)
    await this.resolveOwned(businessId)
    const row = findMockBooking(bookingId)
    if (!row || row.businessId !== businessId) throw ServiceError.notFound('این نوبت یافت نشد.')
    if (row.status !== 'pending' && row.status !== 'confirmed') {
      throw ServiceError.conflict('این نوبت قابل لغو نیست.')
    }
    persistBookingPatch(bookingId, {
      status: 'cancelled',
      cancelledBy: 'business',
      ...(reason?.trim() ? { cancelReason: reason.trim() } : {})
    })
    return this.toItem(findMockBooking(bookingId)!)
  }

  async completeBooking(businessId: EntityId, bookingId: EntityId): Promise<OwnerBookingItem> {
    await delay(200)
    await this.resolveOwned(businessId)
    const row = findMockBooking(bookingId)
    if (!row || row.businessId !== businessId) throw ServiceError.notFound('این نوبت یافت نشد.')
    if (row.status !== 'confirmed') {
      throw ServiceError.conflict('فقط نوبت‌های تأییدشده را می‌توان تکمیل‌شده ثبت کرد.')
    }
    persistBookingPatch(bookingId, { status: 'completed' })
    return this.toItem(findMockBooking(bookingId)!)
  }

  async markNoShowBooking(businessId: EntityId, bookingId: EntityId): Promise<OwnerBookingItem> {
    await delay(200)
    await this.resolveOwned(businessId)
    const row = findMockBooking(bookingId)
    if (!row || row.businessId !== businessId) throw ServiceError.notFound('این نوبت یافت نشد.')
    if (row.status !== 'confirmed') {
      throw ServiceError.conflict('فقط نوبت‌های تأییدشده را می‌توان غیبت ثبت کرد.')
    }
    persistBookingPatch(bookingId, { status: 'no_show' })
    return this.toItem(findMockBooking(bookingId)!)
  }
}
