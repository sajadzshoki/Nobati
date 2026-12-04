import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Business, { type BusinessPaymentMode, type BusinessStatus } from '#models/business'
import BusinessCategory from '#models/business_category'
import BusinessMember from '#models/business_member'
import BusinessAvailability from '#models/business_availability'
import EmployeeAvailabilityOverride from '#models/employee_availability_override'
import Employee from '#models/employee'
import Service from '#models/service'
import Booking from '#models/booking'
import AdminAuditEvent from '#models/admin_audit_event'
import User from '#models/user'
import AppException from '#exceptions/app_exception'
import availabilityConfig from '#config/availability'
import bookingConfig from '#config/booking'
import { newId } from '#utils/id'
import { normalizeIranianMobile } from '#utils/phone'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import { toOwnedBusinessDto } from '#transformers/domain_transformers'
import { buildScheduleSummary, intersectDays } from '#services/availability/schedule_summary'
import type { AvailabilityDay } from '#services/availability/availability_engine'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export interface AdminBusinessListFilter extends PaginationInput {
  q?: string
  status?: BusinessStatus
  categoryId?: string
  city?: string
  isVerified?: boolean
  sortBy?: 'createdAt' | 'name' | 'ratingAverage'
  sortOrder?: 'asc' | 'desc'
}

export interface AdminCreateBusinessInput {
  ownerUserId: string
  name: string
  categoryId: string
  description?: string
  city?: string
  district?: string
  street?: string | null
  phone?: string | null
  status?: BusinessStatus
  isVerified?: boolean
  paymentMode?: BusinessPaymentMode
  concurrentCapacity?: number
}

export interface AdminUpdateBusinessInput {
  name?: string
  categoryId?: string
  description?: string
  city?: string
  district?: string
  street?: string | null
  phone?: string | null
  isVerified?: boolean
  isFeatured?: boolean
  isPopular?: boolean
  paymentMode?: BusinessPaymentMode
  concurrentCapacity?: number
  cancelMinMinutesBeforeStart?: number | null
  timezone?: string
}

export default class AdminBusinessesService {
  async list(filter: AdminBusinessListFilter = {}) {
    const q = Business.query().whereNull('deleted_at')
    if (filter.status) q.where('status', filter.status)
    if (filter.categoryId) q.where('category_id', filter.categoryId)
    if (filter.city?.trim()) q.whereILike('city', `%${filter.city.trim()}%`)
    if (filter.isVerified !== undefined) q.where('is_verified', filter.isVerified)
    if (filter.q?.trim()) {
      const needle = `%${filter.q.trim()}%`
      q.where((sub) => {
        sub
          .whereILike('name', needle)
          .orWhereILike('slug', needle)
          .orWhereILike('city', needle)
          .orWhereILike('district', needle)
      })
    }

    const sortColMap: Record<NonNullable<AdminBusinessListFilter['sortBy']>, string> = {
      createdAt: 'created_at',
      name: 'name',
      ratingAverage: 'rating_average',
    }
    const sortCol = sortColMap[filter.sortBy ?? 'createdAt'] ?? 'created_at'
    const sortOrder = filter.sortOrder === 'asc' ? 'asc' : 'desc'
    q.orderBy(sortCol, sortOrder)

    const result = await paginateQuery(q, filter)
    const catIds = [...new Set(result.items.map((b) => b.categoryId))]
    const ownerIds = [...new Set(result.items.map((b) => b.ownerUserId))]
    const [categories, owners] = await Promise.all([
      catIds.length ? BusinessCategory.query().whereIn('id', catIds) : [],
      ownerIds.length ? User.query().whereIn('id', ownerIds) : [],
    ])
    const catMap = new Map(categories.map((c) => [c.id, c.name]))
    const ownerMap = new Map(owners.map((u) => [u.id, u]))

    return {
      items: result.items.map((b) => {
        const owner = ownerMap.get(b.ownerUserId)
        return {
          ...toOwnedBusinessDto(b),
          categoryName: catMap.get(b.categoryId) ?? null,
          ownerName: owner
            ? [owner.firstName, owner.lastName].filter(Boolean).join(' ').trim() || owner.phone
            : null,
          ownerPhone: owner?.phone ?? null,
          isFeatured: Boolean(b.isFeatured),
          isPopular: Boolean(b.isPopular),
        }
      }),
      meta: result.meta,
    }
  }

  async create(actorUserId: string, input: AdminCreateBusinessInput, ctx?: AuditRequestContext) {
    const owner = await User.query().where('id', input.ownerUserId).whereNull('deleted_at').first()
    if (!owner) throw AppException.validation('کاربر مالک یافت نشد.', 'ownerUserId')
    const category = await BusinessCategory.query()
      .where('id', input.categoryId)
      .whereNull('deleted_at')
      .first()
    if (!category) throw AppException.validation('دسته‌بندی نامعتبر است.', 'categoryId')

    const name = input.name.trim()
    const slug = `${
      name
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '') || 'business'
    }-${newId().slice(-6).toLowerCase()}`
    const phone = input.phone?.trim()
      ? (normalizeIranianMobile(input.phone) ?? input.phone.trim())
      : null

    const created = await db.transaction(async (trx) => {
      const biz = await Business.create(
        {
          id: newId(),
          slug,
          name,
          categoryId: category.id,
          description: input.description?.trim() ?? '',
          phone,
          city: input.city?.trim() ?? '',
          district: input.district?.trim() ?? '',
          street: input.street?.trim() || null,
          geoLat: null,
          geoLng: null,
          coverImageUrl: null,
          logoUrl: null,
          gallery: [],
          ratingAverage: '0',
          ratingCount: 0,
          isVerified: input.isVerified ?? input.status === 'active',
          status: input.status ?? 'active',
          ownerUserId: owner.id,
          timezone: availabilityConfig.defaultTimezone,
          concurrentCapacity: Math.max(
            1,
            input.concurrentCapacity ?? bookingConfig.defaultConcurrentCapacity
          ),
          paymentMode: input.paymentMode ?? bookingConfig.defaultPaymentMode,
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
          businessId: biz.id,
          userId: owner.id,
          role: 'owner',
          employeeId: null,
        },
        { client: trx }
      )

      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.business.create',
          targetType: 'business',
          targetId: biz.id,
          afterState: { name: biz.name, status: biz.status, ownerUserId: owner.id },
          ...ctx,
        },
        trx
      )

      return biz
    })

    return this.get(created.id)
  }

  async get(businessId: string) {
    const biz = await Business.query().where('id', businessId).whereNull('deleted_at').first()
    if (!biz) throw AppException.notFound('کسب‌وکار پیدا نشد.')

    const nowIso = DateTime.now().toUTC().toISO()!
    const [category, owner, empCountRow, svcCountRow, bookCountRow, liveBookRow] =
      await Promise.all([
        BusinessCategory.find(biz.categoryId),
        User.find(biz.ownerUserId),
        Employee.query().where('business_id', biz.id).whereNull('deleted_at').count('* as total'),
        Service.query().where('business_id', biz.id).whereNull('deleted_at').count('* as total'),
        Booking.query().where('business_id', biz.id).count('* as total'),
        Booking.query()
          .where('business_id', biz.id)
          .whereIn('status', [...bookingConfig.liveStatuses])
          .where('end_at', '>', nowIso)
          .count('* as total'),
      ])

    return {
      ...toOwnedBusinessDto(biz),
      categoryName: category?.name ?? null,
      ownerName: owner
        ? [owner.firstName, owner.lastName].filter(Boolean).join(' ').trim() || owner.phone
        : null,
      ownerPhone: owner?.phone ?? null,
      isFeatured: Boolean(biz.isFeatured),
      isPopular: Boolean(biz.isPopular),
      stats: {
        employeeCount: Number(empCountRow[0]?.$extras.total ?? empCountRow[0]?.$extras.count ?? 0),
        serviceCount: Number(svcCountRow[0]?.$extras.total ?? svcCountRow[0]?.$extras.count ?? 0),
        bookingCount: Number(bookCountRow[0]?.$extras.total ?? bookCountRow[0]?.$extras.count ?? 0),
        liveBookingCount: Number(
          liveBookRow[0]?.$extras.total ?? liveBookRow[0]?.$extras.count ?? 0
        ),
      },
    }
  }

  async update(
    actorUserId: string,
    businessId: string,
    input: AdminUpdateBusinessInput,
    ctx?: AuditRequestContext
  ) {
    const biz = await Business.query().where('id', businessId).whereNull('deleted_at').first()
    if (!biz) throw AppException.notFound('کسب‌وکار پیدا نشد.')

    const beforeState = {
      name: biz.name,
      categoryId: biz.categoryId,
      city: biz.city,
      district: biz.district,
      isVerified: biz.isVerified,
      isFeatured: biz.isFeatured,
      isPopular: biz.isPopular,
      paymentMode: biz.paymentMode,
      concurrentCapacity: biz.concurrentCapacity,
    }

    if (input.name !== undefined) {
      const name = input.name.trim()
      if (name.length < 2)
        throw AppException.validation('نام کسب‌وکار باید دست‌کم ۲ حرف باشد.', 'name')
      biz.name = name
    }
    if (input.categoryId !== undefined) {
      const cat = await BusinessCategory.query()
        .where('id', input.categoryId)
        .whereNull('deleted_at')
        .first()
      if (!cat) throw AppException.validation('دسته‌بندی نامعتبر است.', 'categoryId')
      biz.categoryId = cat.id
    }
    if (input.description !== undefined) biz.description = input.description.trim()
    if (input.city !== undefined) biz.city = input.city.trim()
    if (input.district !== undefined) biz.district = input.district.trim()
    if (input.street !== undefined) biz.street = input.street?.trim() || null
    if (input.phone !== undefined) {
      biz.phone = input.phone?.trim()
        ? (normalizeIranianMobile(input.phone) ?? input.phone.trim())
        : null
    }
    if (input.isVerified !== undefined) biz.isVerified = input.isVerified
    if (input.isFeatured !== undefined) biz.isFeatured = input.isFeatured
    if (input.isPopular !== undefined) biz.isPopular = input.isPopular
    if (input.paymentMode !== undefined) biz.paymentMode = input.paymentMode
    if (input.concurrentCapacity !== undefined) {
      biz.concurrentCapacity = Math.max(1, input.concurrentCapacity)
    }
    if (input.cancelMinMinutesBeforeStart !== undefined) {
      biz.cancelMinMinutesBeforeStart = input.cancelMinMinutesBeforeStart
    }
    if (input.timezone !== undefined) biz.timezone = input.timezone

    await biz.save()

    await AuditLogger.record({
      actorUserId,
      action: 'admin.business.update',
      targetType: 'business',
      targetId: biz.id,
      beforeState,
      afterState: {
        name: biz.name,
        categoryId: biz.categoryId,
        city: biz.city,
        district: biz.district,
        isVerified: biz.isVerified,
        isFeatured: biz.isFeatured,
        isPopular: biz.isPopular,
        paymentMode: biz.paymentMode,
        concurrentCapacity: biz.concurrentCapacity,
      },
      ...ctx,
    })

    return this.get(biz.id)
  }

  async setStatus(
    actorUserId: string,
    businessId: string,
    status: BusinessStatus,
    note?: string,
    ctx?: AuditRequestContext
  ) {
    const biz = await Business.query().where('id', businessId).whereNull('deleted_at').first()
    if (!biz) throw AppException.notFound('کسب‌وکار پیدا نشد.')

    const beforeState = { status: biz.status, isVerified: biz.isVerified }
    biz.status = status
    if (status === 'active') biz.isVerified = true
    else if (status === 'suspended') biz.isVerified = false
    await biz.save()

    await AuditLogger.record({
      actorUserId,
      action: `admin.business.status.${status}`,
      targetType: 'business',
      targetId: biz.id,
      payload: { note: note?.trim() || null },
      beforeState,
      afterState: { status: biz.status, isVerified: biz.isVerified },
      ...ctx,
    })

    return this.get(biz.id)
  }

  async softDelete(actorUserId: string, businessId: string, ctx?: AuditRequestContext) {
    const biz = await Business.query().where('id', businessId).whereNull('deleted_at').first()
    if (!biz) throw AppException.notFound('کسب‌وکار پیدا نشد.')

    const nowIso = DateTime.now().toUTC().toISO()!
    const liveBooking = await Booking.query()
      .where('business_id', biz.id)
      .whereIn('status', [...bookingConfig.liveStatuses])
      .where('end_at', '>', nowIso)
      .first()
    if (liveBooking) {
      throw AppException.conflict(
        'ACTIVE_BOOKINGS_EXIST',
        'این کسب‌وکار نوبت فعال پیش‌رو دارد و امکان حذف آن نیست.'
      )
    }

    const beforeState = { status: biz.status, deletedAt: null }
    biz.status = 'suspended'
    biz.isVerified = false
    biz.deletedAt = DateTime.now()
    await biz.save()

    await AuditLogger.record({
      actorUserId,
      action: 'admin.business.delete',
      targetType: 'business',
      targetId: biz.id,
      beforeState,
      afterState: { status: biz.status, deletedAt: biz.deletedAt.toISO() },
      ...ctx,
    })

    return { deleted: true as const, id: biz.id }
  }

  async listEmployees(businessId: string, pagination: PaginationInput = {}) {
    await this.ensureExists(businessId)
    const q = Employee.query()
      .where('business_id', businessId)
      .whereNull('deleted_at')
      .orderBy('first_name', 'asc')
    return paginateQuery(q, pagination, (e) => ({
      id: e.id,
      businessId: e.businessId,
      userId: e.userId,
      firstName: e.firstName,
      lastName: e.lastName,
      displayName: e.displayName,
      title: e.title,
      phone: e.phone,
      status: e.status,
      createdAt: e.createdAt.toISO(),
    }))
  }

  async listServices(businessId: string, pagination: PaginationInput = {}) {
    await this.ensureExists(businessId)
    const q = Service.query()
      .where('business_id', businessId)
      .whereNull('deleted_at')
      .orderBy('name', 'asc')
    return paginateQuery(q, pagination, (s) => ({
      id: s.id,
      businessId: s.businessId,
      name: s.name,
      durationMinutes: s.durationMinutes,
      price: s.priceToman,
      status: s.status,
      paymentMode: s.paymentMode,
      createdAt: s.createdAt.toISO(),
    }))
  }

  async getSchedules(businessId: string) {
    const biz = await this.ensureExists(businessId)
    const [bizAvail, employees, overrides] = await Promise.all([
      BusinessAvailability.query().where('business_id', biz.id).first(),
      Employee.query()
        .where('business_id', biz.id)
        .whereNull('deleted_at')
        .orderBy('first_name', 'asc'),
      EmployeeAvailabilityOverride.query().where('business_id', biz.id),
    ])

    const emptyWeek: AvailabilityDay[] = availabilityConfig.weekdayOrder.map((weekday) => ({
      weekday,
      enabled: false,
      intervals: [],
    }))
    const bizDays = (bizAvail?.days as AvailabilityDay[] | undefined) ?? emptyWeek
    const overrideMap = new Map(overrides.map((o) => [o.employeeId, o]))

    return {
      businessId: biz.id,
      timezone: biz.timezone,
      businessSummary: buildScheduleSummary(bizDays, biz.timezone),
      businessDays: bizDays,
      employees: employees.map((e) => {
        const ov = overrideMap.get(e.id)
        const effective = ov ? intersectDays(bizDays, ov.days as AvailabilityDay[]) : bizDays
        return {
          employeeId: e.id,
          displayName: e.displayName,
          source: ov ? ('custom' as const) : ('business-default' as const),
          summary: buildScheduleSummary(effective, biz.timezone),
        }
      }),
    }
  }

  async listBookings(businessId: string, pagination: PaginationInput = {}) {
    await this.ensureExists(businessId)
    const q = Booking.query().where('business_id', businessId).orderBy('start_at', 'desc')
    const result = await paginateQuery(q, pagination)
    const customerIds = [...new Set(result.items.map((b) => b.customerId))]
    const customers = customerIds.length ? await User.query().whereIn('id', customerIds) : []
    const customerMap = new Map(customers.map((u) => [u.id, u]))

    return {
      items: result.items.map((b) => {
        const c = customerMap.get(b.customerId)
        return {
          id: b.id,
          customerId: b.customerId,
          customerName: c
            ? [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || c.phone
            : 'مشتری',
          serviceName: b.serviceNameSnapshot,
          employeeName: b.employeeNameSnapshot,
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

  async listActivity(businessId: string, pagination: PaginationInput = {}) {
    await this.ensureExists(businessId)
    const q = AdminAuditEvent.query()
      .where('target_type', 'business')
      .where('target_id', businessId)
      .orderBy('created_at', 'desc')
    return paginateQuery(q, pagination, (e) => ({
      id: e.id,
      actorUserId: e.actorUserId,
      action: e.action,
      payload: e.payload,
      beforeState: e.beforeState,
      afterState: e.afterState,
      createdAt: e.createdAt.toISO(),
    }))
  }

  private async ensureExists(businessId: string) {
    const biz = await Business.query().where('id', businessId).whereNull('deleted_at').first()
    if (!biz) throw AppException.notFound('کسب‌وکار پیدا نشد.')
    return biz
  }
}
