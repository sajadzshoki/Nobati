import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Business from '#models/business'
import Service from '#models/service'
import Employee from '#models/employee'
import BusinessAvailability from '#models/business_availability'
import EmployeeAvailabilityOverride from '#models/employee_availability_override'
import Booking from '#models/booking'
import availabilityConfig from '#config/availability'
import AppException from '#exceptions/app_exception'
import {
  activeIntervals,
  buildSlots,
  intersectIntervals,
  timeToMinutes,
  weekdayFromDateKey,
  type AvailabilityDay,
  type DayAvailabilityStatus,
  type LiveBookingWindow,
} from '#services/availability/availability_engine'

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/

export default class AvailabilityQueryService {
  async getDayAvailability(input: {
    businessId: string
    date: string
    serviceId?: string | null
    employeeId?: string | null
    excludeBookingId?: string | null
  }) {
    this.assertValidDateKey(input.date, 'date')
    const [ctx] = await this.evaluateDates({
      businessId: input.businessId,
      dates: [input.date],
      serviceId: input.serviceId,
      employeeId: input.employeeId,
      excludeBookingId: input.excludeBookingId,
    })

    const availableSlots = ctx.slots.filter((s) => s.isAvailable)
    return {
      date: input.date,
      status: ctx.status,
      slots: availableSlots.map((s) => ({
        start: this.combineLocal(input.date, s.start, ctx.timezone),
        end: this.combineLocal(input.date, s.end, ctx.timezone),
        isAvailable: true,
        ...(input.employeeId ? { employeeId: input.employeeId } : {}),
      })),
      window: ctx.window,
      message: ctx.message,
    }
  }

  /**
   * Batched range availability — always executes <= 6 SQL queries regardless
   * of how many dates are requested.
   */
  async getDateAvailability(
    businessId: string,
    dates: string[],
    options: { serviceId?: string | null; employeeId?: string | null } = {}
  ) {
    if (dates.length === 0) return []
    for (const d of dates) {
      this.assertValidDateKey(d, 'from')
    }
    const contexts = await this.evaluateDates({
      businessId,
      dates,
      serviceId: options.serviceId,
      employeeId: options.employeeId,
    })
    return contexts.map((ctx) => ({
      date: ctx.date,
      status: ctx.status,
      hasAvailableSlots: ctx.status === 'available' && ctx.slots.some((s) => s.isAvailable),
      message: ctx.message,
    }))
  }

  async getSlots(input: {
    businessId: string
    date: string
    serviceId?: string | null
    employeeId?: string | null
  }) {
    const day = await this.getDayAvailability(input)
    return day.slots
  }

  private assertValidDateKey(date: string, field: string) {
    if (!DATE_KEY_RE.test(date)) {
      throw AppException.validation('فرمت تاریخ باید YYYY-MM-DD باشد.', field)
    }
    const parsed = DateTime.fromFormat(date, 'yyyy-MM-dd', { zone: 'UTC' })
    if (!parsed.isValid || parsed.toFormat('yyyy-MM-dd') !== date) {
      throw AppException.validation('تاریخ نامعتبر است.', field)
    }
  }

  private async evaluateDates(input: {
    businessId: string
    dates: string[]
    serviceId?: string | null
    employeeId?: string | null
    excludeBookingId?: string | null
  }) {
    const business = await Business.query()
      .where('id', input.businessId)
      .whereNull('deleted_at')
      .first()
    if (!business) {
      return input.dates.map((date) => ({
        date,
        ...this.empty('unavailable', 'چنین کسب‌وکاری در نوبتی ثبت نشده است.'),
      }))
    }

    const timezone = business.timezone || availabilityConfig.defaultTimezone
    const schedule = await BusinessAvailability.query().where('business_id', business.id).first()
    if (!schedule) {
      return input.dates.map((date) => ({
        date,
        ...this.empty(
          'not-configured',
          'این کسب‌وکار هنوز ساعات کاری‌اش را تنظیم نکرده، برای همین ساعتی قابل انتخاب نیست.',
          timezone
        ),
      }))
    }

    let durationMinutes = 30
    if (input.serviceId) {
      const service = await Service.query()
        .where('id', input.serviceId)
        .where('business_id', business.id)
        .first()
      if (!service) {
        return input.dates.map((date) => ({
          date,
          ...this.empty('unavailable', 'این سرویس در این کسب‌وکار پیدا نشد.', timezone),
        }))
      }
      if (service.status !== 'active' || service.deletedAt) {
        return input.dates.map((date) => ({
          date,
          ...this.empty(
            'unavailable',
            'این سرویس فعلاً غیرفعال است و برایش نوبت تازه ساخته نمی‌شود.',
            timezone
          ),
        }))
      }
      durationMinutes = service.durationMinutes
    }

    let overrideDays: AvailabilityDay[] | null = null
    if (input.employeeId) {
      const employee = await Employee.query()
        .where('id', input.employeeId)
        .where('business_id', business.id)
        .first()
      if (!employee || employee.deletedAt) {
        return input.dates.map((date) => ({
          date,
          ...this.empty('unavailable', 'این پرسنل دیگر در این کسب‌وکار تعریف نشده است.', timezone),
        }))
      }
      if (employee.status !== 'active') {
        return input.dates.map((date) => ({
          date,
          ...this.empty(
            'unavailable',
            'این نفر غیرفعال است؛ برای رزرو تازه قابل انتخاب نیست.',
            timezone
          ),
        }))
      }
      if (input.serviceId) {
        const assignment = await db
          .from('employee_services')
          .where('business_id', business.id)
          .where('employee_id', employee.id)
          .where('service_id', input.serviceId)
          .first()
        if (!assignment) {
          return input.dates.map((date) => ({
            date,
            ...this.empty('unavailable', 'این پرسنل این خدمت را ارائه نمی‌دهد.', timezone),
          }))
        }
      }
      const override = await EmployeeAvailabilityOverride.query()
        .where('business_id', business.id)
        .where('employee_id', employee.id)
        .first()
      if (override) {
        overrideDays = override.days as AvailabilityDay[]
      }
    }

    const businessDays = schedule.days as AvailabilityDay[]
    const nowLocal = DateTime.now().setZone(timezone)
    const todayKey = nowLocal.toFormat('yyyy-MM-dd')
    const horizonKey = nowLocal
      .plus({ days: availabilityConfig.horizonDays })
      .toFormat('yyyy-MM-dd')
    const nowMinutes = nowLocal.hour * 60 + nowLocal.minute

    const activeDates = input.dates.filter((d) => d >= todayKey && d <= horizonKey)
    const bookingsByDate =
      activeDates.length > 0
        ? await this.liveBookingsByDate(
            business.id,
            activeDates,
            input.employeeId ?? null,
            timezone,
            input.excludeBookingId
          )
        : new Map<string, LiveBookingWindow[]>()

    const capacity =
      input.employeeId !== null && input.employeeId !== ''
        ? 1
        : Math.max(1, business.concurrentCapacity)

    return input.dates.map((date) => {
      if (date < todayKey) {
        return {
          date,
          status: 'past' as DayAvailabilityStatus,
          message: 'این روز گذشته است.',
          slots: [],
          window: null,
          timezone,
        }
      }
      if (date > horizonKey) {
        return {
          date,
          status: 'unavailable' as DayAvailabilityStatus,
          message: `رزرو فقط تا ${availabilityConfig.horizonDays} روز آینده امکان‌پذیر است.`,
          slots: [],
          window: null,
          timezone,
        }
      }

      const weekday = weekdayFromDateKey(date, timezone)
      if (!weekday) {
        return { date, ...this.empty('unavailable', 'تاریخ نامعتبر است.', timezone) }
      }

      const intervals = overrideDays
        ? intersectIntervals(
            activeIntervals(overrideDays, weekday),
            activeIntervals(businessDays, weekday)
          )
        : activeIntervals(businessDays, weekday)

      if (intervals.length === 0) {
        return {
          date,
          status: 'closed' as DayAvailabilityStatus,
          message: 'در این روز پذیرش نداریم.',
          slots: [],
          window: null,
          timezone,
        }
      }

      const rawSlots = buildSlots({
        intervals,
        durationMinutes,
        bookings: bookingsByDate.get(date) ?? [],
        capacity,
      })

      const slots =
        date === todayKey
          ? rawSlots.map((s) => {
              const startMinutes = timeToMinutes(s.start) ?? 0
              return startMinutes <= nowMinutes ? { ...s, isAvailable: false } : s
            })
          : rawSlots

      const available = slots.some((s) => s.isAvailable)
      const window = {
        start: intervals[0].start,
        end: intervals[intervals.length - 1].end,
      }

      if (!available) {
        return {
          date,
          status: 'fully-booked' as DayAvailabilityStatus,
          message: 'همهٔ وقت‌های این روز رزرو شده‌اند.',
          slots,
          window,
          timezone,
        }
      }

      return {
        date,
        status: 'available' as DayAvailabilityStatus,
        message: null as string | null,
        slots,
        window,
        timezone,
      }
    })
  }

  private async liveBookingsByDate(
    businessId: string,
    dates: string[],
    employeeId: string | null,
    timezone: string,
    excludeBookingId?: string | null
  ): Promise<Map<string, LiveBookingWindow[]>> {
    const sorted = [...dates].sort()
    const rangeStart = DateTime.fromISO(`${sorted[0]}T00:00:00`, { zone: timezone })
    const rangeEnd = DateTime.fromISO(`${sorted[sorted.length - 1]}T00:00:00`, {
      zone: timezone,
    }).plus({ days: 1 })

    const q = Booking.query()
      .where('business_id', businessId)
      .whereIn('status', ['pending', 'confirmed'])
      .where('start_at', '>=', rangeStart.toUTC().toISO()!)
      .where('start_at', '<', rangeEnd.toUTC().toISO()!)

    if (excludeBookingId) q.whereNot('id', excludeBookingId)
    if (employeeId) q.where('employee_id', employeeId)
    else q.whereNull('employee_id')

    const rows = await q
    const map = new Map<string, LiveBookingWindow[]>()
    for (const b of rows) {
      const localStart = b.startAt.setZone(timezone)
      const localEnd = b.endAt.setZone(timezone)
      const key = localStart.toFormat('yyyy-MM-dd')
      const list = map.get(key) ?? []
      list.push({
        startMinutes: localStart.hour * 60 + localStart.minute,
        endMinutes: localEnd.hour * 60 + localEnd.minute,
      })
      map.set(key, list)
    }
    return map
  }

  private combineLocal(date: string, hhmm: string, timezone: string) {
    return DateTime.fromISO(`${date}T${hhmm}:00`, { zone: timezone }).toUTC().toISO()!
  }

  private empty(
    status: DayAvailabilityStatus,
    message: string,
    timezone: string = availabilityConfig.defaultTimezone
  ) {
    return {
      status,
      message,
      slots: [] as ReturnType<typeof buildSlots>,
      window: null as null,
      timezone,
    }
  }
}
