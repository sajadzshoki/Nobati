import { DateTime } from 'luxon'
import Business from '#models/business'
import Service from '#models/service'
import Employee from '#models/employee'
import BusinessAvailability from '#models/business_availability'
import EmployeeAvailabilityOverride from '#models/employee_availability_override'
import Booking from '#models/booking'
import availabilityConfig from '#config/availability'
import {
  activeIntervals,
  buildSlots,
  intersectIntervals,
  weekdayFromDateKey,
  type AvailabilityDay,
  type DayAvailabilityStatus,
  type LiveBookingWindow,
} from '#services/availability/availability_engine'

export default class AvailabilityQueryService {
  async getDayAvailability(input: {
    businessId: string
    date: string
    serviceId?: string | null
    employeeId?: string | null
    excludeBookingId?: string | null
  }) {
    const ctx = await this.dayContext(input)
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

  async getDateAvailability(
    businessId: string,
    dates: string[],
    options: { serviceId?: string | null; employeeId?: string | null } = {}
  ) {
    const out = []
    for (const date of dates) {
      const day = await this.getDayAvailability({
        businessId,
        date,
        serviceId: options.serviceId,
        employeeId: options.employeeId,
      })
      out.push({
        date,
        status: day.status,
        hasAvailableSlots: day.slots.length > 0 && day.status === 'available',
        message: day.message,
      })
    }
    return out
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

  private async dayContext(input: {
    businessId: string
    date: string
    serviceId?: string | null
    employeeId?: string | null
    excludeBookingId?: string | null
  }) {
    const business = await Business.query()
      .where('id', input.businessId)
      .whereNull('deleted_at')
      .first()
    if (!business) {
      return this.empty('unavailable', 'چنین کسب‌وکاری در وقتینو ثبت نشده است.')
    }

    const timezone = business.timezone || availabilityConfig.defaultTimezone
    const schedule = await BusinessAvailability.query().where('business_id', business.id).first()
    if (!schedule) {
      return this.empty(
        'not-configured',
        'این کسب‌وکار هنوز ساعات کاری‌اش را تنظیم نکرده، برای همین ساعتی قابل انتخاب نیست.',
        timezone
      )
    }

    let durationMinutes = 30 as number
    if (input.serviceId) {
      const service = await Service.query()
        .where('id', input.serviceId)
        .where('business_id', business.id)
        .first()
      if (!service) {
        return this.empty('unavailable', 'این سرویس در این کسب‌وکار پیدا نشد.', timezone)
      }
      if (service.status !== 'active' || service.deletedAt) {
        return this.empty(
          'unavailable',
          'این سرویس فعلاً غیرفعال است و برایش نوبت تازه ساخته نمی‌شود.',
          timezone
        )
      }
      durationMinutes = service.durationMinutes
    }

    let intervals = [] as ReturnType<typeof activeIntervals>
    const weekday = weekdayFromDateKey(input.date, timezone)
    if (!weekday) {
      return this.empty('unavailable', 'تاریخ نامعتبر است.', timezone)
    }

    const businessDays = schedule.days as AvailabilityDay[]
    intervals = activeIntervals(businessDays, weekday)

    if (input.employeeId) {
      const employee = await Employee.query()
        .where('id', input.employeeId)
        .where('business_id', business.id)
        .first()
      if (!employee || employee.deletedAt) {
        return this.empty('unavailable', 'این پرسنل دیگر در این کسب‌وکار تعریف نشده است.', timezone)
      }
      if (employee.status !== 'active') {
        return this.empty(
          'unavailable',
          'این نفر غیرفعال است؛ برای رزرو تازه قابل انتخاب نیست.',
          timezone
        )
      }
      const override = await EmployeeAvailabilityOverride.query()
        .where('business_id', business.id)
        .where('employee_id', employee.id)
        .first()
      if (override) {
        intervals = intersectIntervals(
          activeIntervals(override.days as AvailabilityDay[], weekday),
          activeIntervals(businessDays, weekday)
        )
      }
    }

    const todayKey = DateTime.now().setZone(timezone).toFormat('yyyy-MM-dd')
    if (input.date < todayKey) {
      return {
        status: 'past' as DayAvailabilityStatus,
        message: 'این روز گذشته است.',
        slots: [],
        window: null,
        timezone,
      }
    }

    if (intervals.length === 0) {
      return {
        status: 'closed' as DayAvailabilityStatus,
        message: 'در این روز پذیرش نداریم.',
        slots: [],
        window: null,
        timezone,
      }
    }

    const bookings = await this.liveBookingsOfDay(
      business.id,
      input.date,
      input.employeeId ?? null,
      timezone,
      input.excludeBookingId
    )

    const capacity =
      input.employeeId !== null && input.employeeId !== ''
        ? 1
        : Math.max(1, business.concurrentCapacity)

    const slots = buildSlots({
      intervals,
      durationMinutes,
      bookings,
      capacity,
    })

    const available = slots.some((s) => s.isAvailable)
    const window = {
      start: intervals[0].start,
      end: intervals[intervals.length - 1].end,
    }

    if (!available) {
      return {
        status: 'fully-booked' as DayAvailabilityStatus,
        message: 'همهٔ وقت‌های این روز رزرو شده‌اند.',
        slots,
        window,
        timezone,
      }
    }

    return {
      status: 'available' as DayAvailabilityStatus,
      message: null as string | null,
      slots,
      window,
      timezone,
    }
  }

  private async liveBookingsOfDay(
    businessId: string,
    dateKey: string,
    employeeId: string | null,
    timezone: string,
    excludeBookingId?: string | null
  ): Promise<LiveBookingWindow[]> {
    const dayStart = DateTime.fromISO(`${dateKey}T00:00:00`, { zone: timezone })
    const dayEnd = dayStart.plus({ days: 1 })
    const q = Booking.query()
      .where('business_id', businessId)
      .whereIn('status', ['pending', 'confirmed'])
      .where('start_at', '>=', dayStart.toUTC().toISO()!)
      .where('start_at', '<', dayEnd.toUTC().toISO()!)

    if (excludeBookingId) q.whereNot('id', excludeBookingId)
    if (employeeId) q.where('employee_id', employeeId)
    else q.whereNull('employee_id')

    const rows = await q
    return rows.map((b) => {
      const localStart = b.startAt.setZone(timezone)
      const localEnd = b.endAt.setZone(timezone)
      return {
        startMinutes: localStart.hour * 60 + localStart.minute,
        endMinutes: localEnd.hour * 60 + localEnd.minute,
      }
    })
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
