import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Business from '#models/business'
import Employee from '#models/employee'
import Service from '#models/service'
import Booking from '#models/booking'
import BookingEvent from '#models/booking_event'
import User from '#models/user'
import BusinessAvailability from '#models/business_availability'
import EmployeeAvailabilityOverride from '#models/employee_availability_override'
import availabilityConfig from '#config/availability'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import { buildScheduleSummary, intersectDays } from '#services/availability/schedule_summary'
import type { AvailabilityDay } from '#services/availability/availability_engine'
import ActivityService from '#services/analytics/activity_service'

export interface EmployeeEmploymentSummary {
  employeeId: string
  businessId: string
  businessName: string
  businessCity: string
  businessDistrict: string
  businessLogoUrl: string | null
  firstName: string
  lastName: string
  fullName: string
  title: string | null
  status: 'active' | 'inactive'
  timezone: string
}

export interface EmployeeBookingItem {
  id: string
  businessId: string
  businessName: string
  serviceId: string
  serviceName: string
  employeeId: string
  customerId: string
  customerName: string
  start: string
  end: string
  status: string
  paymentStatus: string
  price: number
  notes: string | null
  cancelledBy: string | null
  cancelReason: string | null
}

export type EmployeeBookingScope = 'today' | 'upcoming' | 'past' | 'all'

export interface EmployeeBookingFilter extends PaginationInput {
  employeeId?: string
  scope?: EmployeeBookingScope
  status?: string
  date?: string
  q?: string
}

export default class EmployeeWorkspaceService {
  private async listEmployments(userId: string): Promise<EmployeeEmploymentSummary[]> {
    const rows = await db
      .from('employees')
      .join('businesses', 'businesses.id', 'employees.business_id')
      .where('employees.user_id', userId)
      .whereNull('employees.deleted_at')
      .whereNull('businesses.deleted_at')
      .orderBy('businesses.name', 'asc')
      .select(
        'employees.id as employeeId',
        'employees.business_id as businessId',
        'businesses.name as businessName',
        'businesses.city as businessCity',
        'businesses.district as businessDistrict',
        'businesses.logo_url as businessLogoUrl',
        'businesses.timezone as timezone',
        'employees.first_name as firstName',
        'employees.last_name as lastName',
        'employees.title as title',
        'employees.status as status'
      )

    return rows.map((r) => ({
      employeeId: r.employeeId,
      businessId: r.businessId,
      businessName: r.businessName,
      businessCity: r.businessCity ?? '',
      businessDistrict: r.businessDistrict ?? '',
      businessLogoUrl: r.businessLogoUrl ?? null,
      firstName: r.firstName,
      lastName: r.lastName,
      fullName: `${r.firstName} ${r.lastName}`.trim(),
      title: r.title ?? null,
      status: r.status === 'inactive' ? 'inactive' : 'active',
      timezone: r.timezone ?? availabilityConfig.defaultTimezone,
    }))
  }

  private resolveTargetEmployments(
    employments: EmployeeEmploymentSummary[],
    employeeId?: string
  ): {
    selected: EmployeeEmploymentSummary | null
    scopedIds: string[]
  } {
    if (employeeId) {
      const match = employments.find((e) => e.employeeId === employeeId)
      if (!match) {
        throw AppException.forbidden('شما به این پروفایل پرسنلی دسترسی ندارید.')
      }
      return { selected: match, scopedIds: [match.employeeId] }
    }
    return {
      selected: employments[0] ?? null,
      scopedIds: employments.map((e) => e.employeeId),
    }
  }

  async getDashboard(userId: string, employeeId?: string) {
    const employments = await this.listEmployments(userId)
    const { selected, scopedIds } = this.resolveTargetEmployments(employments, employeeId)
    const now = DateTime.now()

    if (scopedIds.length === 0) {
      return {
        employments: [],
        currentEmployment: null,
        metrics: {
          todayCount: 0,
          upcomingCount: 0,
          pendingCount: 0,
          completedCount: 0,
        },
        today: [],
        next: null,
        generatedAt: now.toISO()!,
      }
    }

    const tz = selected?.timezone ?? availabilityConfig.defaultTimezone
    const zonedNow = now.setZone(tz)
    const dayStart = zonedNow.startOf('day').toUTC().toISO()!
    const dayEnd = zonedNow.endOf('day').toUTC().toISO()!
    const nowUtc = now.toUTC().toISO()!

    const [todayRows, upcomingRows, pendingCountRow, completedCountRow] = await Promise.all([
      Booking.query()
        .whereIn('employee_id', scopedIds)
        .where('start_at', '>=', dayStart)
        .where('start_at', '<=', dayEnd)
        .whereIn('status', ['pending', 'confirmed', 'completed', 'no_show'])
        .orderBy('start_at', 'asc')
        .limit(50),
      Booking.query()
        .whereIn('employee_id', scopedIds)
        .where('start_at', '>=', nowUtc)
        .whereIn('status', ['pending', 'confirmed'])
        .orderBy('start_at', 'asc')
        .limit(20),
      Booking.query()
        .whereIn('employee_id', scopedIds)
        .where('status', 'pending')
        .count('* as total'),
      Booking.query()
        .whereIn('employee_id', scopedIds)
        .where('status', 'completed')
        .count('* as total'),
    ])

    const todayItems = await this.toItems(todayRows)
    const nextItems = await this.toItems(upcomingRows.slice(0, 1))

    return {
      employments,
      currentEmployment: selected,
      metrics: {
        todayCount: todayRows.filter((b) => b.status === 'pending' || b.status === 'confirmed')
          .length,
        upcomingCount: upcomingRows.length,
        pendingCount: Number(
          pendingCountRow[0]?.$extras.total ?? pendingCountRow[0]?.$extras.count ?? 0
        ),
        completedCount: Number(
          completedCountRow[0]?.$extras.total ?? completedCountRow[0]?.$extras.count ?? 0
        ),
      },
      today: todayItems,
      next: nextItems[0] ?? null,
      generatedAt: now.toISO()!,
    }
  }

  async getSchedule(userId: string, employeeId?: string) {
    const employments = await this.listEmployments(userId)
    const { selected } = this.resolveTargetEmployments(employments, employeeId)

    if (!selected) {
      return {
        employments: [],
        currentEmployment: null,
        schedule: null,
        services: [],
      }
    }

    const business = await Business.query()
      .where('id', selected.businessId)
      .whereNull('deleted_at')
      .first()
    if (!business) {
      throw AppException.notFound('کسب‌وکار پیدا نشد.')
    }

    const [bizAvail, override, assignedServiceRows] = await Promise.all([
      BusinessAvailability.query().where('business_id', business.id).first(),
      EmployeeAvailabilityOverride.query()
        .where('business_id', business.id)
        .where('employee_id', selected.employeeId)
        .first(),
      db
        .from('employee_services')
        .join('services', 'services.id', 'employee_services.service_id')
        .where('employee_services.employee_id', selected.employeeId)
        .whereNull('services.deleted_at')
        .orderBy('services.name', 'asc')
        .select(
          'services.id',
          'services.name',
          'services.duration_minutes as durationMinutes',
          'services.price_toman as priceToman',
          'services.status'
        ),
    ])

    const emptyWeek: AvailabilityDay[] = availabilityConfig.weekdayOrder.map((weekday) => ({
      weekday,
      enabled: false,
      intervals: [],
    }))

    const businessDays = (bizAvail?.days as AvailabilityDay[] | undefined) ?? emptyWeek
    const hasCustom = Boolean(override?.days)
    const effectiveDays = hasCustom
      ? intersectDays(businessDays, override!.days as AvailabilityDay[])
      : businessDays
    const timezone = business.timezone || availabilityConfig.defaultTimezone

    return {
      employments,
      currentEmployment: selected,
      schedule: {
        source: hasCustom ? ('custom' as const) : ('business-default' as const),
        timezone,
        days: effectiveDays,
        summary: buildScheduleSummary(effectiveDays, timezone),
      },
      services: assignedServiceRows.map((s) => ({
        id: s.id,
        name: s.name,
        durationMinutes: Number(s.durationMinutes),
        price: Number(s.priceToman),
        status: s.status === 'inactive' ? 'inactive' : 'active',
      })),
    }
  }

  async listBookings(userId: string, filter: EmployeeBookingFilter = {}) {
    const employments = await this.listEmployments(userId)
    const { selected, scopedIds } = this.resolveTargetEmployments(employments, filter.employeeId)

    if (scopedIds.length === 0) {
      return {
        items: [],
        meta: { total: 0, page: 1, perPage: 25, lastPage: 1 },
      }
    }

    const tz = selected?.timezone ?? availabilityConfig.defaultTimezone
    const now = DateTime.now()
    const zonedNow = now.setZone(tz)
    const scope = filter.scope ?? 'all'

    const q = Booking.query().whereIn('employee_id', scopedIds)

    if (scope === 'today') {
      const start = zonedNow.startOf('day').toUTC().toISO()!
      const end = zonedNow.endOf('day').toUTC().toISO()!
      q.where('start_at', '>=', start).where('start_at', '<=', end).orderBy('start_at', 'asc')
    } else if (scope === 'upcoming') {
      q.where('start_at', '>=', now.toUTC().toISO()!)
        .whereIn('status', ['pending', 'confirmed'])
        .orderBy('start_at', 'asc')
    } else if (scope === 'past') {
      q.where((builder) => {
        builder
          .where('start_at', '<', now.toUTC().toISO()!)
          .orWhereNotIn('status', ['pending', 'confirmed'])
      }).orderBy('start_at', 'desc')
    } else {
      q.orderBy('start_at', 'desc')
    }

    if (filter.status) {
      q.where('status', filter.status)
    }

    if (filter.date) {
      const parsedDate = DateTime.fromISO(filter.date, { zone: tz })
      if (parsedDate.isValid) {
        q.where('start_at', '>=', parsedDate.startOf('day').toUTC().toISO()!).where(
          'start_at',
          '<=',
          parsedDate.endOf('day').toUTC().toISO()!
        )
      }
    }

    if (filter.q?.trim()) {
      const needle = `%${filter.q.trim().toLowerCase()}%`
      const matchingUsers = await User.query()
        .whereRaw("LOWER(COALESCE(first_name, '') || ' ' || COALESCE(last_name, '')) LIKE ?", [
          needle,
        ])
        .select('id')
      const customerIds = matchingUsers.map((u) => u.id)
      q.where((sub) => {
        sub.whereRaw('LOWER(service_name_snapshot) LIKE ?', [needle])
        if (customerIds.length > 0) {
          sub.orWhereIn('customer_id', customerIds)
        }
      })
    }

    return paginateQuery(q, filter, async (row) => {
      const [item] = await this.toItems([row])
      return item!
    })
  }

  async confirmBooking(userId: string, bookingId: string) {
    return this.transitionBooking(userId, bookingId, {
      allowedFrom: ['pending'],
      nextStatus: 'confirmed',
      eventType: 'confirmed_by_employee',
      activityType: 'booking.confirmed',
      clearHold: true,
      invalidMessage: 'فقط نوبت‌های در انتظار تأیید را می‌توان تأیید کرد.',
    })
  }

  async completeBooking(userId: string, bookingId: string) {
    return this.transitionBooking(userId, bookingId, {
      allowedFrom: ['confirmed'],
      nextStatus: 'completed',
      eventType: 'completed_by_employee',
      activityType: 'booking.completed',
      clearHold: false,
      invalidMessage: 'فقط نوبت‌های تأییدشده را می‌توان تکمیل‌شده ثبت کرد.',
    })
  }

  async markNoShowBooking(userId: string, bookingId: string) {
    return this.transitionBooking(userId, bookingId, {
      allowedFrom: ['confirmed'],
      nextStatus: 'no_show',
      eventType: 'no_show_by_employee',
      activityType: 'booking.no_show',
      clearHold: false,
      invalidMessage: 'فقط نوبت‌های تأییدشده را می‌توان غیبت ثبت کرد.',
    })
  }

  private async transitionBooking(
    userId: string,
    bookingId: string,
    config: {
      allowedFrom: string[]
      nextStatus: 'confirmed' | 'completed' | 'no_show'
      eventType: string
      activityType: string
      clearHold: boolean
      invalidMessage: string
    }
  ) {
    const updated = await db.transaction(async (trx) => {
      const booking = await Booking.query({ client: trx })
        .where('id', bookingId)
        .forUpdate()
        .first()
      if (!booking) {
        throw AppException.notFound('این نوبت یافت نشد.')
      }

      if (!booking.employeeId) {
        throw AppException.forbidden('این نوبت به پرسنل مشخصی اختصاص نیافته است.')
      }

      const ownEmployee = await Employee.query({ client: trx })
        .where('id', booking.employeeId)
        .where('user_id', userId)
        .whereNull('deleted_at')
        .first()
      if (!ownEmployee) {
        throw AppException.forbidden('شما فقط مجاز به مدیریت نوبت‌های اختصاص‌یافته به خود هستید.')
      }

      if (!config.allowedFrom.includes(booking.status)) {
        throw AppException.conflict('INVALID_STATUS', config.invalidMessage)
      }

      booking.status = config.nextStatus
      if (config.clearHold) {
        booking.holdExpiresAt = null
      }
      await booking.save()

      await BookingEvent.create(
        {
          id: newId(),
          bookingId: booking.id,
          eventType: config.eventType,
          actorUserId: userId,
          payload: { employeeId: ownEmployee.id },
        },
        { client: trx }
      )

      await ActivityService.recordSafe(
        {
          userId,
          eventType: config.activityType,
          entityType: 'booking',
          entityId: booking.id,
          metadata: {
            by: 'employee',
            businessId: booking.businessId,
            employeeId: ownEmployee.id,
          },
        },
        trx
      )

      return booking
    })

    const [item] = await this.toItems([updated])
    return item!
  }

  private async toItems(rows: Booking[]): Promise<EmployeeBookingItem[]> {
    if (rows.length === 0) return []
    const customerIds = [...new Set(rows.map((r) => r.customerId))]
    const businessIds = [...new Set(rows.map((r) => r.businessId))]
    const serviceIds = [...new Set(rows.map((r) => r.serviceId))]

    const [customers, businesses, services] = await Promise.all([
      User.query().whereIn('id', customerIds),
      Business.query().whereIn('id', businessIds),
      Service.query().whereIn('id', serviceIds),
    ])

    const customerById = new Map(customers.map((u) => [u.id, u]))
    const businessById = new Map(businesses.map((b) => [b.id, b]))
    const serviceById = new Map(services.map((s) => [s.id, s]))

    return rows.map((row) => {
      const customer = customerById.get(row.customerId)
      const customerName = customer
        ? [customer.firstName, customer.lastName].filter(Boolean).join(' ').trim() || 'مشتری نوبتی'
        : 'مشتری نوبتی'
      const business = businessById.get(row.businessId)
      const service = serviceById.get(row.serviceId)
      return {
        id: row.id,
        businessId: row.businessId,
        businessName: business?.name ?? 'کسب‌وکار',
        serviceId: row.serviceId,
        serviceName: row.serviceNameSnapshot || service?.name || 'خدمت',
        employeeId: row.employeeId ?? '',
        customerId: row.customerId,
        customerName,
        start: row.startAt.toUTC().toISO()!,
        end: row.endAt.toUTC().toISO()!,
        status: row.status,
        paymentStatus: row.paymentStatus,
        price: row.priceToman,
        notes: row.notes ?? null,
        cancelledBy: row.cancelledBy ?? null,
        cancelReason: row.cancellationReason ?? null,
      }
    })
  }
}
