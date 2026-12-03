import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Employee, { type EmployeeStatus } from '#models/employee'
import EmployeeService from '#models/employee_service'
import EmployeeAvailabilityOverride from '#models/employee_availability_override'
import BusinessAvailability from '#models/business_availability'
import BusinessMember from '#models/business_member'
import Business from '#models/business'
import Service from '#models/service'
import Booking from '#models/booking'
import User from '#models/user'
import AppException from '#exceptions/app_exception'
import availabilityConfig from '#config/availability'
import bookingConfig from '#config/booking'
import { newId } from '#utils/id'
import { normalizeIranianMobile } from '#utils/phone'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import { buildScheduleSummary, intersectDays } from '#services/availability/schedule_summary'
import type { AvailabilityDay } from '#services/availability/availability_engine'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export interface AdminEmployeeListFilter extends PaginationInput {
  q?: string
  businessId?: string
  status?: EmployeeStatus
  linked?: boolean
}

export interface AdminCreateEmployeeInput {
  businessId: string
  firstName: string
  lastName: string
  title?: string | null
  phone?: string | null
  status?: EmployeeStatus
  serviceIds?: string[]
}

export interface AdminUpdateEmployeeInput {
  businessId?: string
  firstName?: string
  lastName?: string
  title?: string | null
  phone?: string | null
  status?: EmployeeStatus
}

export default class AdminEmployeesService {
  async list(filter: AdminEmployeeListFilter = {}) {
    const q = Employee.query().whereNull('deleted_at')
    if (filter.businessId) q.where('business_id', filter.businessId)
    if (filter.status) q.where('status', filter.status)
    if (filter.linked === true) q.whereNotNull('user_id')
    if (filter.linked === false) q.whereNull('user_id')
    if (filter.q?.trim()) {
      const needle = `%${filter.q.trim()}%`
      q.where((sub) => {
        sub
          .whereILike('first_name', needle)
          .orWhereILike('last_name', needle)
          .orWhereILike('title', needle)
          .orWhereILike('phone', needle)
      })
    }
    q.orderBy('created_at', 'desc')

    const result = await paginateQuery(q, filter)
    const bizIds = [...new Set(result.items.map((e) => e.businessId))]
    const empIds = result.items.map((e) => e.id)
    const [businesses, empServices] = await Promise.all([
      bizIds.length ? Business.query().whereIn('id', bizIds) : [],
      empIds.length ? EmployeeService.query().whereIn('employee_id', empIds) : [],
    ])
    const bizMap = new Map(businesses.map((b) => [b.id, b.name]))
    const svcCountMap = new Map<string, number>()
    for (const row of empServices) {
      svcCountMap.set(row.employeeId, (svcCountMap.get(row.employeeId) ?? 0) + 1)
    }

    return {
      items: result.items.map((e) => ({
        id: e.id,
        businessId: e.businessId,
        businessName: bizMap.get(e.businessId) ?? 'کسب‌وکار',
        userId: e.userId,
        firstName: e.firstName,
        lastName: e.lastName,
        displayName: e.displayName,
        title: e.title,
        phone: e.phone,
        status: e.status,
        serviceCount: svcCountMap.get(e.id) ?? 0,
        createdAt: e.createdAt.toISO(),
      })),
      meta: result.meta,
    }
  }

  async create(actorUserId: string, input: AdminCreateEmployeeInput, ctx?: AuditRequestContext) {
    const business = await Business.query()
      .where('id', input.businessId)
      .whereNull('deleted_at')
      .first()
    if (!business) throw AppException.validation('کسب‌وکار نامعتبر است.', 'businessId')

    const serviceIds = [...new Set(input.serviceIds ?? [])]
    if (serviceIds.length > 0) {
      const valid = await Service.query()
        .where('business_id', business.id)
        .whereIn('id', serviceIds)
        .whereNull('deleted_at')
      if (valid.length !== serviceIds.length) {
        throw AppException.validation('یک یا چند سرویس متعلق به این کسب‌وکار نیست.', 'serviceIds')
      }
    }

    const phone = input.phone?.trim()
      ? (normalizeIranianMobile(input.phone) ?? input.phone.trim())
      : null

    const created = await db.transaction(async (trx) => {
      const emp = await Employee.create(
        {
          id: newId(),
          businessId: business.id,
          userId: null,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          title: input.title?.trim() || null,
          phone,
          avatarUrl: null,
          status: input.status ?? 'active',
          deletedAt: null,
        },
        { client: trx }
      )

      for (const serviceId of serviceIds) {
        await EmployeeService.create(
          {
            id: newId(),
            employeeId: emp.id,
            serviceId,
          },
          { client: trx }
        )
      }

      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.employee.create',
          targetType: 'employee',
          targetId: emp.id,
          afterState: {
            businessId: emp.businessId,
            displayName: emp.displayName,
            status: emp.status,
          },
          ...ctx,
        },
        trx
      )
      return emp
    })

    return this.get(created.id)
  }

  async get(employeeId: string) {
    const emp = await Employee.query().where('id', employeeId).whereNull('deleted_at').first()
    if (!emp) throw AppException.notFound('پرسنل پیدا نشد.')

    const [business, links, bookRow, linkedUser] = await Promise.all([
      Business.find(emp.businessId),
      EmployeeService.query().where('employee_id', emp.id),
      Booking.query().where('employee_id', emp.id).count('* as total'),
      emp.userId ? User.find(emp.userId) : null,
    ])

    const serviceIds = links.map((l) => l.serviceId)
    const services = serviceIds.length
      ? await Service.query().whereIn('id', serviceIds).whereNull('deleted_at')
      : []

    return {
      id: emp.id,
      businessId: emp.businessId,
      businessName: business?.name ?? 'کسب‌وکار',
      userId: emp.userId,
      linkedUserPhone: linkedUser?.phone ?? null,
      firstName: emp.firstName,
      lastName: emp.lastName,
      displayName: emp.displayName,
      title: emp.title,
      phone: emp.phone,
      avatarUrl: emp.avatarUrl,
      status: emp.status,
      serviceIds,
      services: services.map((s) => ({
        id: s.id,
        name: s.name,
        durationMinutes: s.durationMinutes,
        price: s.priceToman,
        status: s.status,
      })),
      bookingCount: Number(bookRow[0]?.$extras.total ?? bookRow[0]?.$extras.count ?? 0),
      createdAt: emp.createdAt.toISO(),
      updatedAt: emp.updatedAt?.toISO() ?? null,
    }
  }

  async update(
    actorUserId: string,
    employeeId: string,
    input: AdminUpdateEmployeeInput,
    ctx?: AuditRequestContext
  ) {
    const emp = await Employee.query().where('id', employeeId).whereNull('deleted_at').first()
    if (!emp) throw AppException.notFound('پرسنل پیدا نشد.')

    const beforeState = {
      businessId: emp.businessId,
      firstName: emp.firstName,
      lastName: emp.lastName,
      title: emp.title,
      phone: emp.phone,
      status: emp.status,
    }

    const reassigning = Boolean(input.businessId && input.businessId !== emp.businessId)
    if (reassigning) {
      const targetBiz = await Business.query()
        .where('id', input.businessId!)
        .whereNull('deleted_at')
        .first()
      if (!targetBiz) throw AppException.validation('کسب‌وکار مقصد یافت نشد.', 'businessId')

      const nowIso = DateTime.now().toUTC().toISO()!
      const liveBooking = await Booking.query()
        .where('employee_id', emp.id)
        .whereIn('status', [...bookingConfig.liveStatuses])
        .where('end_at', '>', nowIso)
        .first()
      if (liveBooking) {
        throw AppException.conflict(
          'ACTIVE_BOOKINGS_EXIST',
          'این پرسنل در کسب‌وکار فعلی نوبت پیش‌رو دارد و امکان انتقال وجود ندارد.'
        )
      }
    }

    await db.transaction(async (trx) => {
      const locked = await Employee.query({ client: trx })
        .where('id', emp.id)
        .forUpdate()
        .firstOrFail()
      const oldBusinessId = locked.businessId

      if (input.firstName !== undefined) locked.firstName = input.firstName.trim()
      if (input.lastName !== undefined) locked.lastName = input.lastName.trim()
      if (input.title !== undefined) locked.title = input.title?.trim() || null
      if (input.phone !== undefined) {
        locked.phone = input.phone?.trim()
          ? (normalizeIranianMobile(input.phone) ?? input.phone.trim())
          : null
      }
      if (input.status !== undefined) locked.status = input.status

      if (reassigning && input.businessId) {
        locked.businessId = input.businessId
        await EmployeeService.query({ client: trx }).where('employee_id', locked.id).delete()
        await EmployeeAvailabilityOverride.query({ client: trx })
          .where('employee_id', locked.id)
          .delete()

        if (locked.userId) {
          await BusinessMember.query({ client: trx })
            .where('business_id', oldBusinessId)
            .where('user_id', locked.userId)
            .where('employee_id', locked.id)
            .delete()
          const existingMember = await BusinessMember.query({ client: trx })
            .where('business_id', input.businessId)
            .where('user_id', locked.userId)
            .first()
          if (!existingMember) {
            await BusinessMember.create(
              {
                id: newId(),
                businessId: input.businessId,
                userId: locked.userId,
                role: 'employee',
                employeeId: locked.id,
              },
              { client: trx }
            )
          }
        }
      }

      await locked.save()

      await AuditLogger.record(
        {
          actorUserId,
          action: reassigning ? 'admin.employee.reassign' : 'admin.employee.update',
          targetType: 'employee',
          targetId: locked.id,
          beforeState,
          afterState: {
            businessId: locked.businessId,
            firstName: locked.firstName,
            lastName: locked.lastName,
            title: locked.title,
            phone: locked.phone,
            status: locked.status,
          },
          ...ctx,
        },
        trx
      )
    })

    return this.get(emp.id)
  }

  async setStatus(
    actorUserId: string,
    employeeId: string,
    status: EmployeeStatus,
    ctx?: AuditRequestContext
  ) {
    const emp = await Employee.query().where('id', employeeId).whereNull('deleted_at').first()
    if (!emp) throw AppException.notFound('پرسنل پیدا نشد.')
    const beforeState = { status: emp.status }
    emp.status = status
    await emp.save()
    await AuditLogger.record({
      actorUserId,
      action: `admin.employee.status.${status}`,
      targetType: 'employee',
      targetId: emp.id,
      beforeState,
      afterState: { status: emp.status },
      ...ctx,
    })
    return this.get(emp.id)
  }

  async assignServices(
    actorUserId: string,
    employeeId: string,
    serviceIds: string[],
    ctx?: AuditRequestContext
  ) {
    const emp = await Employee.query().where('id', employeeId).whereNull('deleted_at').first()
    if (!emp) throw AppException.notFound('پرسنل پیدا نشد.')

    const unique = [...new Set(serviceIds)]
    if (unique.length > 0) {
      const valid = await Service.query()
        .where('business_id', emp.businessId)
        .whereIn('id', unique)
        .whereNull('deleted_at')
      if (valid.length !== unique.length) {
        throw AppException.validation('سرویس‌ها باید متعلق به همان کسب‌وکار باشند.', 'serviceIds')
      }
    }

    const previous = await EmployeeService.query().where('employee_id', emp.id)
    await db.transaction(async (trx) => {
      await EmployeeService.query({ client: trx }).where('employee_id', emp.id).delete()
      for (const sid of unique) {
        await EmployeeService.create(
          { id: newId(), employeeId: emp.id, serviceId: sid },
          { client: trx }
        )
      }
      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.employee.services',
          targetType: 'employee',
          targetId: emp.id,
          beforeState: { serviceIds: previous.map((p) => p.serviceId) },
          afterState: { serviceIds: unique },
          ...ctx,
        },
        trx
      )
    })

    return this.get(emp.id)
  }

  async getSchedule(employeeId: string) {
    const emp = await Employee.query().where('id', employeeId).whereNull('deleted_at').first()
    if (!emp) throw AppException.notFound('پرسنل پیدا نشد.')
    const business = await Business.findOrFail(emp.businessId)
    const [bizAvail, override] = await Promise.all([
      BusinessAvailability.query().where('business_id', business.id).first(),
      EmployeeAvailabilityOverride.query()
        .where('business_id', business.id)
        .where('employee_id', emp.id)
        .first(),
    ])
    const emptyWeek: AvailabilityDay[] = availabilityConfig.weekdayOrder.map((weekday) => ({
      weekday,
      enabled: false,
      intervals: [],
    }))
    const bizDays = (bizAvail?.days as AvailabilityDay[] | undefined) ?? emptyWeek
    const effective = override
      ? intersectDays(bizDays, override.days as AvailabilityDay[])
      : bizDays
    return {
      employeeId: emp.id,
      businessId: business.id,
      source: override ? ('custom' as const) : ('business-default' as const),
      timezone: business.timezone,
      days: effective,
      summary: buildScheduleSummary(effective, business.timezone),
    }
  }

  async listBookings(employeeId: string, pagination: PaginationInput = {}) {
    const emp = await Employee.query().where('id', employeeId).whereNull('deleted_at').first()
    if (!emp) throw AppException.notFound('پرسنل پیدا نشد.')
    const q = Booking.query().where('employee_id', emp.id).orderBy('start_at', 'desc')
    const result = await paginateQuery(q, pagination)
    const customerIds = [...new Set(result.items.map((b) => b.customerId))]
    const customers = customerIds.length ? await User.query().whereIn('id', customerIds) : []
    const customerMap = new Map(customers.map((u) => [u.id, u]))
    return {
      items: result.items.map((b) => {
        const c = customerMap.get(b.customerId)
        return {
          id: b.id,
          businessId: b.businessId,
          customerName: c
            ? [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.phone
            : 'مشتری',
          serviceName: b.serviceNameSnapshot,
          start: b.startAt.toUTC().toISO(),
          end: b.endAt.toUTC().toISO(),
          status: b.status,
          paymentStatus: b.paymentStatus,
          price: b.priceToman,
        }
      }),
      meta: result.meta,
    }
  }
}
