import type { AuthService } from '~/services/auth/auth-service'
import type { AvailabilityDay } from '~/types/availability'
import type { EntityId } from '~/types/common'
import type {
  EmployeeAssignedService,
  EmployeeBookingItem,
  EmployeeBookingsFilter,
  EmployeeBookingsPage,
  EmployeeDashboard,
  EmployeeEmploymentSummary,
  EmployeeWorkspaceScheduleView,
  MyEmployeeInvite
} from '~/types/employee-workspace'
import { APP_TIMEZONE } from '~/config/timezone'
import { WEEKDAY_ORDER } from '~/config/availability'
import { allMockBookings } from '~/services/mocks/bookings'
import { persistBookingPatch } from '~/services/mocks/booking-state'
import { MOCK_BUSINESSES } from '~/services/mocks/businesses'
import { mockCustomerName } from '~/services/mocks/customers'
import { persistBusinessEmployee, resolveBusinessEmployees } from '~/services/mocks/employee-state'
import { resolveBusinessSchedule, resolveEmployeeSchedule } from '~/services/mocks/availability-state'
import { resolveBusinessServices } from '~/services/mocks/service-state'
import { acceptMockInvite, listMockPendingInvitesForPhone } from '~/services/mocks/employee-invite-state'
import { ServiceError } from '~/utils/errors'
import { intersectDays } from '~/utils/schedule'
import { buildScheduleSummary } from '~/utils/schedule-summary'
import type { EmployeeWorkspaceService } from './employee-workspace-service'

export class MockEmployeeWorkspaceService implements EmployeeWorkspaceService {
  constructor(private readonly auth: AuthService) {}

  private async requireUser() {
    const session = await this.auth.getCurrentSession()
    if (!session) throw ServiceError.unauthorized()
    return session.user
  }

  private async listEmployments(): Promise<EmployeeEmploymentSummary[]> {
    const user = await this.requireUser()
    const out: EmployeeEmploymentSummary[] = []
    for (const business of MOCK_BUSINESSES) {
      const employees = resolveBusinessEmployees(business.id)
      for (const emp of employees) {
        if (emp.userId === user.id) {
          out.push({
            employeeId: emp.id,
            businessId: business.id,
            businessName: business.name,
            businessCity: business.address.city,
            businessDistrict: business.address.district,
            businessLogoUrl: business.logoUrl ?? null,
            firstName: emp.firstName,
            lastName: emp.lastName,
            fullName: `${emp.firstName} ${emp.lastName}`.trim(),
            title: emp.title ?? null,
            status: emp.status,
            timezone: business.timezone || APP_TIMEZONE
          })
        }
      }
    }
    return out
  }

  private toItem(b: ReturnType<typeof allMockBookings>[number]): EmployeeBookingItem {
    const business = MOCK_BUSINESSES.find(biz => biz.id === b.businessId)
    return {
      id: b.id,
      businessId: b.businessId,
      businessName: business?.name ?? 'کسب‌وکار',
      serviceId: b.serviceId,
      serviceName: b.serviceSnapshot?.name ?? 'خدمت',
      employeeId: b.employeeId ?? '',
      customerId: b.customerId,
      customerName: mockCustomerName(b.customerId),
      start: b.start,
      end: b.end,
      status: b.status,
      paymentStatus: b.paymentStatus ?? 'unpaid',
      price: b.price,
      notes: b.notes ?? null,
      cancelledBy: b.cancelledBy ?? null,
      cancelReason: b.cancelReason ?? null
    }
  }

  private resolveTarget(employments: EmployeeEmploymentSummary[], employeeId?: EntityId) {
    if (employeeId) {
      const match = employments.find(e => e.employeeId === employeeId)
      if (!match) throw ServiceError.forbidden('شما به این پروفایل پرسنلی دسترسی ندارید.')
      return { selected: match, scopedIds: [match.employeeId] }
    }
    return { selected: employments[0] ?? null, scopedIds: employments.map(e => e.employeeId) }
  }

  async getDashboard(employeeId?: EntityId): Promise<EmployeeDashboard> {
    await delay(200)
    const employments = await this.listEmployments()
    const { selected, scopedIds } = this.resolveTarget(employments, employeeId)
    const now = new Date()
    const todayKey = now.toISOString().slice(0, 10)

    const mine = allMockBookings().filter(b => b.employeeId && scopedIds.includes(b.employeeId))
    const today = mine
      .filter(b => b.start.slice(0, 10) === todayKey && ['pending', 'confirmed', 'completed', 'no_show'].includes(b.status))
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
    const upcoming = mine
      .filter(b => new Date(b.start).getTime() >= now.getTime() && (b.status === 'pending' || b.status === 'confirmed'))
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())

    return {
      employments,
      currentEmployment: selected,
      metrics: {
        todayCount: today.filter(b => b.status === 'pending' || b.status === 'confirmed').length,
        upcomingCount: upcoming.length,
        pendingCount: mine.filter(b => b.status === 'pending').length,
        completedCount: mine.filter(b => b.status === 'completed').length
      },
      today: today.map(b => this.toItem(b)),
      next: upcoming[0] ? this.toItem(upcoming[0]) : null,
      generatedAt: now.toISOString()
    }
  }

  async getSchedule(employeeId?: EntityId): Promise<EmployeeWorkspaceScheduleView> {
    await delay(200)
    const employments = await this.listEmployments()
    const { selected } = this.resolveTarget(employments, employeeId)

    if (!selected) {
      return { employments: [], currentEmployment: null, schedule: null, services: [] }
    }

    const emptyDays: AvailabilityDay[] = WEEKDAY_ORDER.map(weekday => ({
      weekday,
      enabled: false,
      intervals: []
    }))
    const biz = resolveBusinessSchedule(selected.businessId)
    const emp = resolveEmployeeSchedule(selected.businessId, selected.employeeId)
    const businessDays = biz.days ?? emptyDays
    const isCustom = emp?.source === 'custom' && Boolean(emp.days)
    const effectiveDays = isCustom && emp?.days
      ? intersectDays(emp.days, businessDays)
      : businessDays

    const employeeRecord = resolveBusinessEmployees(selected.businessId).find(e => e.id === selected.employeeId)
    const services: EmployeeAssignedService[] = resolveBusinessServices(selected.businessId)
      .filter(s => employeeRecord?.serviceIds.includes(s.id))
      .map(s => ({
        id: s.id,
        name: s.name,
        durationMinutes: s.durationMinutes,
        price: s.price,
        status: s.status
      }))

    return {
      employments,
      currentEmployment: selected,
      schedule: {
        source: isCustom ? 'custom' : 'business-default',
        timezone: selected.timezone,
        days: effectiveDays,
        summary: buildScheduleSummary(effectiveDays, selected.timezone)
      },
      services
    }
  }

  async listBookings(filter: EmployeeBookingsFilter = {}): Promise<EmployeeBookingsPage> {
    await delay(200)
    const employments = await this.listEmployments()
    const { scopedIds } = this.resolveTarget(employments, filter.employeeId)
    const now = Date.now()
    const todayKey = new Date().toISOString().slice(0, 10)

    let rows = allMockBookings().filter(b => b.employeeId && scopedIds.includes(b.employeeId))
    const scope = filter.scope ?? 'all'
    if (scope === 'today') {
      rows = rows.filter(b => b.start.slice(0, 10) === todayKey)
    }
    else if (scope === 'upcoming') {
      rows = rows.filter(b => new Date(b.start).getTime() >= now && (b.status === 'pending' || b.status === 'confirmed'))
    }
    else if (scope === 'past') {
      rows = rows.filter(b => new Date(b.start).getTime() < now || (b.status !== 'pending' && b.status !== 'confirmed'))
    }

    if (filter.status) {
      rows = rows.filter(b => b.status === filter.status)
    }
    if (filter.date) {
      rows = rows.filter(b => b.start.slice(0, 10) === filter.date)
    }

    let items = rows.map(b => this.toItem(b))
    if (filter.q?.trim()) {
      const needle = filter.q.trim().toLowerCase()
      items = items.filter(i =>
        i.customerName.toLowerCase().includes(needle)
        || i.serviceName.toLowerCase().includes(needle)
        || i.businessName.toLowerCase().includes(needle)
      )
    }

    items.sort((a, b) =>
      scope === 'past' || scope === 'all'
        ? new Date(b.start).getTime() - new Date(a.start).getTime()
        : new Date(a.start).getTime() - new Date(b.start).getTime()
    )

    const page = Math.max(1, filter.page ?? 1)
    const perPage = Math.max(1, Math.min(100, filter.perPage ?? 20))
    const start = (page - 1) * perPage
    const sliced = items.slice(start, start + perPage)

    return {
      items: sliced,
      meta: {
        total: items.length,
        page,
        perPage,
        lastPage: Math.max(1, Math.ceil(items.length / perPage))
      }
    }
  }

  private async transition(
    bookingId: EntityId,
    allowedFrom: Array<'pending' | 'confirmed'>,
    nextStatus: 'confirmed' | 'completed' | 'no_show'
  ): Promise<EmployeeBookingItem> {
    await delay(250)
    const employments = await this.listEmployments()
    const scopedIds = new Set(employments.map(e => e.employeeId))
    const booking = allMockBookings().find(b => b.id === bookingId)
    if (!booking) throw ServiceError.notFound('این نوبت یافت نشد.')
    if (!booking.employeeId || !scopedIds.has(booking.employeeId)) {
      throw ServiceError.forbidden('شما فقط مجاز به مدیریت نوبت‌های اختصاص‌یافته به خود هستید.')
    }
    if (!allowedFrom.includes(booking.status as 'pending' | 'confirmed')) {
      throw ServiceError.conflict('تغییر وضعیت این نوبت ممکن نیست.')
    }
    persistBookingPatch(booking.id, { status: nextStatus })
    return this.toItem({ ...booking, status: nextStatus })
  }

  confirmBooking(bookingId: EntityId): Promise<EmployeeBookingItem> {
    return this.transition(bookingId, ['pending'], 'confirmed')
  }

  completeBooking(bookingId: EntityId): Promise<EmployeeBookingItem> {
    return this.transition(bookingId, ['confirmed'], 'completed')
  }

  markNoShowBooking(bookingId: EntityId): Promise<EmployeeBookingItem> {
    return this.transition(bookingId, ['confirmed'], 'no_show')
  }

  async listMyInvites(): Promise<MyEmployeeInvite[]> {
    await delay(200)
    const user = await this.requireUser()
    return listMockPendingInvitesForPhone(user.phone).map(i => ({
      id: i.id,
      token: i.token,
      businessId: i.businessId,
      businessName: i.businessName,
      employeeId: i.employeeId,
      employeeName: i.employeeName,
      expiresAt: i.expiresAt
    }))
  }

  async acceptInvite(token: string): Promise<{ businessId: EntityId; employeeId: EntityId; linked: boolean }> {
    await delay(250)
    const user = await this.requireUser()
    const accepted = acceptMockInvite(token)
    if (!accepted || accepted.phone !== user.phone) {
      throw ServiceError.notFound('دعوت معتبر پیدا نشد.')
    }
    const employee = resolveBusinessEmployees(accepted.businessId).find(e => e.id === accepted.employeeId)
    if (employee) {
      persistBusinessEmployee(accepted.businessId, {
        ...employee,
        userId: user.id,
        phone: accepted.phone,
        updatedAt: new Date().toISOString()
      })
    }
    return { businessId: accepted.businessId, employeeId: accepted.employeeId, linked: true }
  }
}
