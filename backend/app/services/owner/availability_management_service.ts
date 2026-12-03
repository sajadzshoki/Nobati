import Business from '#models/business'
import Employee from '#models/employee'
import Service from '#models/service'
import BusinessAvailability from '#models/business_availability'
import EmployeeAvailabilityOverride from '#models/employee_availability_override'
import db from '@adonisjs/lucid/services/db'
import availabilityConfig, { type Weekday } from '#config/availability'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import {
  validateIntervals,
  employeeInsideBusiness,
  type AvailabilityDay,
  type AvailabilityInterval,
} from '#services/availability/availability_engine'
import {
  buildScheduleSummary,
  intersectDays,
  listFa,
  weekdayLabelFa,
} from '#services/availability/schedule_summary'
import { assertOwnedBusiness } from '#services/owner/owner_access'

type ScheduleSource = 'business-default' | 'custom'
type ScheduleInput = { source: ScheduleSource; days?: AvailabilityDay[] }

export default class AvailabilityManagementService {
  /* ─────────────────────────── business schedule ─────────────────────────── */

  async getBusiness(userId: string, businessId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    return this.businessView(business)
  }

  /** Whole-week replace (atomic) — never a day-by-day patch. */
  async saveBusiness(userId: string, businessId: string, days: AvailabilityDay[]) {
    const business = await assertOwnedBusiness(userId, businessId)
    const normalized = this.normalizeWeek(days)
    const existing = await BusinessAvailability.query().where('business_id', business.id).first()
    if (existing) {
      existing.timezone = business.timezone
      existing.days = normalized
      await existing.save()
    } else {
      await BusinessAvailability.create({
        id: newId(),
        businessId: business.id,
        timezone: business.timezone,
        days: normalized,
      })
    }
    return this.businessView(business)
  }

  /* ─────────────────────────── employee schedules ─────────────────────────── */

  async listEmployees(userId: string, businessId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const employees = await Employee.query()
      .where('business_id', business.id)
      .whereNull('deleted_at')
      .orderBy('first_name', 'asc')
    const businessDays = await this.businessDays(business.id)
    const overrides = await EmployeeAvailabilityOverride.query().where('business_id', business.id)
    const overrideByEmployee = new Map(overrides.map((o) => [o.employeeId, o]))
    const bookableByEmployee = await this.bookableFlags(business.id, employees)

    return employees.map((employee) =>
      this.summaryOf(
        business,
        employee,
        overrideByEmployee.get(employee.id) ?? null,
        businessDays,
        bookableByEmployee.get(employee.id) ?? false
      )
    )
  }

  async getEmployee(userId: string, businessId: string, employeeId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const employee = await this.findEmployee(business.id, employeeId)
    return this.detailOf(business, employee)
  }

  async saveEmployee(userId: string, businessId: string, employeeId: string, input: ScheduleInput) {
    const business = await assertOwnedBusiness(userId, businessId)
    const employee = await this.findEmployee(business.id, employeeId)

    if (input.source === 'business-default') {
      await EmployeeAvailabilityOverride.query()
        .where('business_id', business.id)
        .where('employee_id', employee.id)
        .delete()
      return this.detailOf(business, employee)
    }

    const businessDays = await this.businessDays(business.id)
    if (!businessDays) {
      throw AppException.validation(
        'اول ساعات کاری کسب‌وکار را تنظیم کنید؛ برنامهٔ اختصاصی پرسنل باید داخل آن بگنجد.',
        'days'
      )
    }

    const normalized = this.normalizeWeek(input.days ?? [])
    const conflictDays = employeeInsideBusiness(normalized, businessDays)
    if (conflictDays.length > 0) {
      throw AppException.validation(this.conflictMessage(conflictDays)!, 'days')
    }

    const existingOverride = await EmployeeAvailabilityOverride.query()
      .where('business_id', business.id)
      .where('employee_id', employee.id)
      .first()
    if (existingOverride) {
      existingOverride.days = normalized
      await existingOverride.save()
    } else {
      await EmployeeAvailabilityOverride.create({
        id: newId(),
        businessId: business.id,
        employeeId: employee.id,
        days: normalized,
      })
    }
    return this.detailOf(business, employee)
  }

  /** Same as `saveEmployee(..., { source: 'business-default' })` — explicit intent. */
  async resetEmployeeToBusinessDefault(userId: string, businessId: string, employeeId: string) {
    return this.saveEmployee(userId, businessId, employeeId, { source: 'business-default' })
  }

  /* ─────────────────────────── internals ─────────────────────────── */

  private async findEmployee(businessId: string, employeeId: string): Promise<Employee> {
    const employee = await Employee.query()
      .where('id', employeeId)
      .where('business_id', businessId)
      .whereNull('deleted_at')
      .first()
    if (!employee) {
      throw AppException.notFound('چنین پرسنلی در این کسب‌وکار ثبت نشده است.')
    }
    return employee
  }

  private async businessDays(businessId: string): Promise<AvailabilityDay[] | null> {
    const row = await BusinessAvailability.query().where('business_id', businessId).first()
    return row ? (row.days as AvailabilityDay[]) : null
  }

  private async businessView(business: Business) {
    const row = await BusinessAvailability.query().where('business_id', business.id).first()
    const days = row ? (row.days as AvailabilityDay[]) : null
    return {
      businessId: business.id,
      schedule: days
        ? {
            businessId: business.id,
            timezone: business.timezone,
            days,
            source: 'business-default' as const,
            updatedAt: row!.updatedAt?.toISO() ?? undefined,
          }
        : null,
      summary: days ? buildScheduleSummary(days, business.timezone) : null,
      timezone: business.timezone,
    }
  }

  /** Bookable = active + at least one *active* service assigned (single employee). */
  private async isBookable(employeeId: string, status: string): Promise<boolean> {
    if (status !== 'active') return false
    const row = await db
      .from('employee_services')
      .join('services', 'services.id', 'employee_services.service_id')
      .where('employee_services.employee_id', employeeId)
      .where('services.status', 'active')
      .whereNull('services.deleted_at')
      .count('* as total')
    return Number(row[0]?.total ?? 0) > 0
  }

  /** Same as `isBookable` but batched for a whole business (avoids N+1 in `listEmployees`). */
  private async bookableFlags(businessId: string, employees: Employee[]) {
    const links = await db.from('employee_services').where('business_id', businessId)
    const activeServices = await Service.query()
      .where('business_id', businessId)
      .where('status', 'active')
      .whereNull('deleted_at')
    const activeServiceIds = new Set(activeServices.map((s) => s.id))
    const countByEmployee = new Map<string, number>()
    for (const link of links) {
      if (!activeServiceIds.has(link.service_id)) continue
      countByEmployee.set(link.employee_id, (countByEmployee.get(link.employee_id) ?? 0) + 1)
    }
    const out = new Map<string, boolean>()
    for (const employee of employees) {
      out.set(
        employee.id,
        employee.status === 'active' && (countByEmployee.get(employee.id) ?? 0) > 0
      )
    }
    return out
  }

  private noteFor(employee: Employee, conflictDays: Weekday[], bookable: boolean): string | null {
    const parts: string[] = []
    if (conflictDays.length > 0) {
      parts.push(
        `ساعت ${listFa(conflictDays.map(weekdayLabelFa))} او بیرون از ساعات کسب‌وکار است ` +
          'و تا ساعت کسب‌وکار عوض نشود، در رزرو اعمال نمی‌شود.'
      )
    }
    if (employee.status !== 'active') {
      parts.push(
        'این نفر غیرفعال است؛ برنامهٔ ساعتش نگه داشته می‌شود ولی رزرو تازه‌ای از آن ساخته نمی‌شود.'
      )
    } else if (!bookable) {
      parts.push(
        'سرویسی به او اختصاص نیافته؛ ساعت کاری‌اش قابل تنظیم است، تا سرویس بگیرد رزروی از آن ساخته نمی‌شود.'
      )
    }
    return parts.length > 0 ? parts.join(' ') : null
  }

  private conflictMessage(conflictDays: Weekday[]): string | null {
    if (conflictDays.length === 0) return null
    return (
      `ساعت اختصاصی در ${listFa(conflictDays.map(weekdayLabelFa))} بیرون از ساعات کسب‌وکار است؛ ` +
      'لطفاً بازه‌ها را داخل ساعت کسب‌وکار تنظیم کنید یا ساعت کسب‌وکار را گسترش دهید.'
    )
  }

  /** Shared fields of `EmployeeScheduleSummary` — used by both list and detail views. */
  private summaryOf(
    business: Business,
    employee: Employee,
    overrideRow: EmployeeAvailabilityOverride | null,
    businessDays: AvailabilityDay[] | null,
    bookable: boolean
  ) {
    const customDays = overrideRow ? (overrideRow.days as AvailabilityDay[]) : null
    const source: ScheduleSource = overrideRow ? 'custom' : 'business-default'
    const daysForSummary = customDays ?? businessDays
    const conflictDays =
      customDays && businessDays ? employeeInsideBusiness(customDays, businessDays) : []

    return {
      employeeId: employee.id,
      displayName: employee.displayName,
      status: employee.status,
      source,
      headline:
        source === 'custom'
          ? daysForSummary
            ? buildScheduleSummary(daysForSummary, business.timezone).headline
            : 'برنامهٔ اختصاصی تنظیم نشده'
          : 'مطابق ساعات کاری کسب‌وکار',
      summary: daysForSummary ? buildScheduleSummary(daysForSummary, business.timezone) : null,
      conflictDays,
      bookable,
      note: this.noteFor(employee, conflictDays, bookable),
    }
  }

  private async detailOf(business: Business, employee: Employee) {
    const businessView = await this.businessView(business)
    const businessDays = businessView.schedule?.days ?? null
    const overrideRow = await EmployeeAvailabilityOverride.query()
      .where('business_id', business.id)
      .where('employee_id', employee.id)
      .first()
    const bookable = await this.isBookable(employee.id, employee.status)
    const summary = this.summaryOf(business, employee, overrideRow, businessDays, bookable)

    const customDays = overrideRow ? (overrideRow.days as AvailabilityDay[]) : null
    const daysForEffective = customDays ?? businessDays
    const effective =
      daysForEffective && businessDays ? intersectDays(daysForEffective, businessDays) : null

    return {
      ...summary,
      businessId: business.id,
      business: businessView,
      conflictMessage: this.conflictMessage(summary.conflictDays),
      schedule: customDays
        ? {
            businessId: business.id,
            employeeId: employee.id,
            timezone: business.timezone,
            days: customDays,
            source: 'custom' as const,
            updatedAt: overrideRow!.updatedAt?.toISO() ?? undefined,
          }
        : null,
      effective,
    }
  }

  /** All 7 weekdays present, canonical order, each day's intervals validated. */
  private normalizeWeek(days: AvailabilityDay[]): AvailabilityDay[] {
    const byWeekday = new Map(days.map((d) => [d.weekday, d]))
    return availabilityConfig.weekdayOrder.map((weekday) => {
      const day = byWeekday.get(weekday)
      if (!day || typeof day.enabled !== 'boolean') {
        throw AppException.validation(
          `برنامهٔ روز ${weekdayLabelFa(weekday)} یافت نشد یا نامعتبر است.`,
          'days'
        )
      }
      const intervals: AvailabilityInterval[] = day.enabled ? (day.intervals ?? []) : []
      if (day.enabled) {
        if (intervals.length === 0) {
          throw AppException.validation(
            `برای روز ${weekdayLabelFa(weekday)} حداقل یک بازهٔ زمانی وارد کنید.`,
            'days'
          )
        }
        const error = validateIntervals(intervals)
        if (error) throw AppException.validation(error, 'days')
      }
      return {
        weekday,
        enabled: day.enabled,
        intervals: [...intervals].sort(
          (a, b) => this.timeToMinutes(a.start) - this.timeToMinutes(b.start)
        ),
      }
    })
  }

  private timeToMinutes(hhmm: string): number {
    const [h, m] = hhmm.split(':').map(Number)
    return (h ?? 0) * 60 + (m ?? 0)
  }
}
