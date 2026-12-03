import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import env from '#start/env'
import Employee from '#models/employee'
import EmployeeInvite from '#models/employee_invite'
import BusinessMember from '#models/business_member'
import Service from '#models/service'
import Booking from '#models/booking'
import User from '#models/user'
import bookingConfig from '#config/booking'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { normalizeIranianMobile } from '#utils/phone'
import { validateEmployeeInput, type EmployeeInputLike } from '#utils/validation'
import { toBookableEmployeeDto } from '#transformers/domain_transformers'
import { assertOwnedBusiness } from '#services/owner/owner_access'

type EmployeeStatus = 'active' | 'inactive'
type RemoveBlocker = 'has_live_bookings' | null
type RemovePolicy = { canRemove: boolean; blocker: RemoveBlocker; hint: string | null }
type LinkedAccount = { state: 'linked' | 'none'; accountActive: boolean }

export type EmployeeInput = EmployeeInputLike & { serviceIds: string[] }

export default class EmployeeManagementService {
  async list(userId: string, businessId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const employees = await Employee.query()
      .where('business_id', business.id)
      .whereNull('deleted_at')
      .orderBy('first_name', 'asc')
    const context = await this.buildContext(business.id, employees)
    return Promise.all(employees.map((e) => this.view(e, context)))
  }

  async get(userId: string, businessId: string, employeeId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const employee = await this.findEmployee(business.id, employeeId)
    const context = await this.buildContext(business.id, [employee])
    return this.view(employee, context)
  }

  async create(userId: string, businessId: string, input: EmployeeInput) {
    const business = await assertOwnedBusiness(userId, businessId)
    const fields = this.toFields(input)
    const serviceIds = await this.resolveServiceIds(business.id, input.serviceIds)
    const employee = await Employee.create({
      id: newId(),
      businessId: business.id,
      userId: null,
      ...fields,
      deletedAt: null,
    })
    await this.replaceServiceLinks(business.id, employee.id, serviceIds)
    const context = await this.buildContext(business.id, [employee])
    return this.view(employee, context)
  }

  async update(userId: string, businessId: string, employeeId: string, input: EmployeeInput) {
    const business = await assertOwnedBusiness(userId, businessId)
    const employee = await this.findEmployee(business.id, employeeId)
    const fields = this.toFields(input)
    const serviceIds = await this.resolveServiceIds(business.id, input.serviceIds)
    employee.merge(fields)
    await employee.save()
    await this.replaceServiceLinks(business.id, employee.id, serviceIds)
    const context = await this.buildContext(business.id, [employee])
    return this.view(employee, context)
  }

  async setStatus(userId: string, businessId: string, employeeId: string, status: EmployeeStatus) {
    const business = await assertOwnedBusiness(userId, businessId)
    const employee = await this.findEmployee(business.id, employeeId)
    if (status !== 'active' && status !== 'inactive') {
      throw AppException.validation('وضعیت پرسنل نامعتبر است.', 'status')
    }
    if (employee.status !== status) {
      employee.status = status
      await employee.save()
    }
    const context = await this.buildContext(business.id, [employee])
    return this.view(employee, context)
  }

  /** The only place `employee_services` is written from — always a full replace. */
  async assignServices(
    userId: string,
    businessId: string,
    employeeId: string,
    serviceIds: string[]
  ) {
    const business = await assertOwnedBusiness(userId, businessId)
    const employee = await this.findEmployee(business.id, employeeId)
    const resolved = await this.resolveServiceIds(business.id, serviceIds)
    await this.replaceServiceLinks(business.id, employee.id, resolved)
    const context = await this.buildContext(business.id, [employee])
    return this.view(employee, context)
  }

  /**
   * Temporary (O3): finds a user by phone and links them — no invite/OTP flow yet.
   * Disabled by default (`EMPLOYEE_LINK_ENABLED` unset/false) because linking by
   * phone alone is an account-takeover risk: anyone who knows a phone number
   * could get an owner to link their employee record to an unrelated account.
   */
  async linkAccount(userId: string, businessId: string, employeeId: string, phone: string) {
    if (!env.get('EMPLOYEE_LINK_ENABLED')) {
      throw AppException.forbidden(
        'اتصال حساب کاربری پرسنل فعلاً غیرفعال است؛ جریان امن دعوت هنوز نهایی نشده است.'
      )
    }
    const business = await assertOwnedBusiness(userId, businessId)
    const employee = await this.findEmployee(business.id, employeeId)
    const normalized = normalizeIranianMobile(phone)
    if (!normalized) {
      throw AppException.validation('شماره موبایل معتبر وارد کنید.', 'phone')
    }
    const account = await User.findBy('phone', normalized)
    if (!account) {
      throw AppException.notFound('کاربری با این شماره در نوبتی ثبت‌نام نکرده است.')
    }
    await db.transaction(async (trx) => {
      employee.useTransaction(trx)
      employee.userId = account.id
      await employee.save()

      const existing = await BusinessMember.query({ client: trx })
        .where('business_id', business.id)
        .where('user_id', account.id)
        .first()
      if (!existing) {
        await BusinessMember.create(
          {
            id: newId(),
            businessId: business.id,
            userId: account.id,
            role: 'employee',
            employeeId: employee.id,
          },
          { client: trx }
        )
      } else if (existing.role === 'employee' || !existing.employeeId) {
        existing.role = 'employee'
        existing.employeeId = employee.id
        await existing.save()
      }
    })
    const context = await this.buildContext(business.id, [employee])
    return this.view(employee, context)
  }

  async unlinkAccount(userId: string, businessId: string, employeeId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const employee = await this.findEmployee(business.id, employeeId)
    await db.transaction(async (trx) => {
      employee.useTransaction(trx)
      const prevUserId = employee.userId
      employee.userId = null
      await employee.save()

      const memberQuery = BusinessMember.query({ client: trx })
        .where('business_id', business.id)
        .where('role', 'employee')
      if (prevUserId) {
        memberQuery.where((q) => q.where('employee_id', employee.id).orWhere('user_id', prevUserId))
      } else {
        memberQuery.where('employee_id', employee.id)
      }
      await memberQuery.delete()
    })
    const context = await this.buildContext(business.id, [employee])
    return this.view(employee, context)
  }

  async remove(userId: string, businessId: string, employeeId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const employee = await this.findEmployee(business.id, employeeId)
    const counts = await this.counts(business.id, employeeId)
    const policy = this.removePolicy(employee, counts)
    if (!policy.canRemove) {
      throw AppException.conflict('CONFLICT', policy.hint ?? 'این نفر فعلاً قابل حذف نیست.')
    }
    const now = DateTime.now()
    await db.transaction(async (trx) => {
      employee.useTransaction(trx)
      employee.deletedAt = now
      await employee.save()

      await BusinessMember.query({ client: trx })
        .where('business_id', business.id)
        .where('employee_id', employee.id)
        .delete()

      await EmployeeInvite.query({ client: trx })
        .where('employee_id', employee.id)
        .whereNull('accepted_at')
        .whereNull('revoked_at')
        .update({ revoked_at: now.toSQL(), updated_at: now.toSQL() })
    })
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

  private toFields(input: EmployeeInputLike) {
    const error = validateEmployeeInput(input)
    if (error) throw AppException.validation(error.message, error.field)
    return {
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      title: input.title?.trim() || null,
      phone: input.phone ? (normalizeIranianMobile(input.phone) ?? input.phone.trim()) : null,
      avatarUrl: input.avatarUrl ?? null,
      status: input.status,
    }
  }

  /** Unknown/foreign service id → Not Found (never silently dropped). */
  private async resolveServiceIds(businessId: string, serviceIds: string[]): Promise<string[]> {
    const unique = [...new Set(serviceIds)]
    if (unique.length === 0) return []
    const known = await Service.query()
      .where('business_id', businessId)
      .whereNull('deleted_at')
      .whereIn('id', unique)
    if (known.length !== unique.length) {
      throw AppException.notFound('چنین سرویسی در این کسب‌وکار ثبت نشده است.')
    }
    return known.map((s) => s.id)
  }

  private async replaceServiceLinks(businessId: string, employeeId: string, serviceIds: string[]) {
    await db.transaction(async (trx) => {
      await trx
        .from('employee_services')
        .where('business_id', businessId)
        .where('employee_id', employeeId)
        .delete()
      if (serviceIds.length === 0) return
      await trx.table('employee_services').insert(
        serviceIds.map((serviceId) => ({
          id: newId(),
          business_id: businessId,
          employee_id: employeeId,
          service_id: serviceId,
          created_at: DateTime.now().toSQL(),
        }))
      )
    })
  }

  private async counts(businessId: string, employeeId: string) {
    const allRow = await Booking.query()
      .where('business_id', businessId)
      .where('employee_id', employeeId)
      .count('* as total')
    const liveRow = await Booking.query()
      .where('business_id', businessId)
      .where('employee_id', employeeId)
      .whereIn('status', [...bookingConfig.liveStatuses])
      .where('end_at', '>', DateTime.now().toUTC().toISO()!)
      .count('* as total')
    return {
      all: Number(allRow[0].$extras.total ?? 0),
      live: Number(liveRow[0].$extras.total ?? 0),
    }
  }

  private removePolicy(employee: Employee, counts: { all: number; live: number }): RemovePolicy {
    if (counts.live > 0) {
      return {
        canRemove: false,
        blocker: 'has_live_bookings',
        hint: `این نفر ${counts.live} نوبت پیش‌رو دارد و حذف نمی‌شود. تا تکلیف آن نوبت‌ها روشن شود، «غیرفعال‌کردن» همان کاری را می‌کند که می‌خواهید.`,
      }
    }
    if (employee.userId) {
      return {
        canRemove: false,
        blocker: null,
        hint: 'این پرسنل به یک حساب کاربری متصل است؛ اول اتصال را از همین صفحه قطع کنید.',
      }
    }
    if (counts.all > 0) {
      return {
        canRemove: true,
        blocker: null,
        hint: `${counts.all} نوبتِ گذشته به این نفر اشاره می‌کند؛ آن رکوردها در تاریخچه با نام خودش می‌مانند.`,
      }
    }
    return { canRemove: true, blocker: null, hint: null }
  }

  private async linkedAccountOf(employee: Employee): Promise<LinkedAccount> {
    if (!employee.userId) return { state: 'none', accountActive: false }
    const account = await User.find(employee.userId)
    return { state: 'linked', accountActive: account !== null }
  }

  /** Batched lookups shared across `view()` calls for a list of employees. */
  private async buildContext(businessId: string, employees: Employee[]) {
    const services = await Service.query()
      .where('business_id', businessId)
      .whereNull('deleted_at')
      .orderBy('name', 'asc')

    const links = await db.from('employee_services').where('business_id', businessId)
    const serviceIdsByEmployee = new Map<string, string[]>()
    for (const link of links) {
      const list = serviceIdsByEmployee.get(link.employee_id) ?? []
      list.push(link.service_id)
      serviceIdsByEmployee.set(link.employee_id, list)
    }

    const allEmployees = await Employee.query()
      .where('business_id', businessId)
      .whereNull('deleted_at')
      .orderBy('first_name', 'asc')

    return {
      services,
      serviceIdsByEmployee,
      allEmployees,
      employeesInScope: employees,
    }
  }

  /** Which active services would lose *every* active employee if this one left. */
  private orphanedServiceNames(
    employee: Employee,
    context: Awaited<ReturnType<EmployeeManagementService['buildContext']>>
  ): string[] {
    const mine = new Set(context.serviceIdsByEmployee.get(employee.id) ?? [])
    const activeServices = context.services.filter((s) => s.status === 'active' && mine.has(s.id))
    const otherActiveEmployees = context.allEmployees.filter(
      (e) => e.id !== employee.id && e.status === 'active'
    )
    return activeServices
      .filter((service) => {
        const covered = otherActiveEmployees.some((other) =>
          (context.serviceIdsByEmployee.get(other.id) ?? []).includes(service.id)
        )
        return !covered
      })
      .map((s) => s.name)
  }

  private async view(
    employee: Employee,
    context: Awaited<ReturnType<EmployeeManagementService['buildContext']>>
  ) {
    const serviceIds = context.serviceIdsByEmployee.get(employee.id) ?? []
    const activeServiceCount = context.services.filter(
      (s) => s.status === 'active' && serviceIds.includes(s.id)
    ).length
    const counts = await this.counts(employee.businessId, employee.id)
    const linkedAccount = await this.linkedAccountOf(employee)

    return {
      ...toBookableEmployeeDto(employee, serviceIds),
      firstName: employee.firstName,
      lastName: employee.lastName,
      phone: employee.phone,
      userId: employee.userId,
      displayName: employee.displayName,
      activeServiceCount,
      orphanedServiceNames: this.orphanedServiceNames(employee, context),
      liveBookingCount: counts.live,
      bookingCount: counts.all,
      removePolicy: this.removePolicy(employee, counts),
      linkedAccount,
      createdAt: employee.createdAt?.toISO() ?? undefined,
      updatedAt: employee.updatedAt?.toISO() ?? undefined,
    }
  }
}
