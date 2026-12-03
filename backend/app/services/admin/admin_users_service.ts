import { createHash } from 'node:crypto'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import User, { type AdminRole, type UserStatus } from '#models/user'
import UserActivityEvent from '#models/user_activity_event'
import Booking from '#models/booking'
import Payment from '#models/payment'
import Business from '#models/business'
import Employee from '#models/employee'
import BusinessMember from '#models/business_member'
import AppException from '#exceptions/app_exception'
import bookingConfig from '#config/booking'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import { normalizeName, validateNamePart } from '#utils/validation'
import { normalizeIranianMobile } from '#utils/phone'
import { newId } from '#utils/id'
import { resolveAdminRole } from '#services/admin/system_admin'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export interface AdminUserListFilter extends PaginationInput {
  q?: string
  status?: UserStatus
  adminRole?: AdminRole | 'none'
  includeDeleted?: boolean
  sortBy?: 'createdAt' | 'registrationSeq' | 'lastLoginAt' | 'phone'
  sortOrder?: 'asc' | 'desc'
}

export interface AdminUpdateUserInput {
  firstName?: string | null
  lastName?: string | null
  email?: string | null
  marketingOptIn?: boolean
  adminRole?: AdminRole | null
}

function toSafeUserSummary(user: User) {
  return {
    id: user.id,
    registrationSeq: Number(user.registrationSeq ?? 0),
    phone: user.phone,
    email: user.email ?? null,
    firstName: user.firstName ?? '',
    lastName: user.lastName ?? '',
    fullName: [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.phone,
    avatarUrl: user.avatarUrl ?? null,
    status: user.status ?? 'active',
    statusReason: user.statusReason ?? null,
    suspendedAt: user.suspendedAt?.toISO() ?? null,
    lastLoginAt: user.lastLoginAt?.toISO() ?? null,
    marketingOptIn: Boolean(user.marketingOptIn),
    marketingConsentAt: user.marketingConsentAt?.toISO() ?? null,
    isSystemAdmin: Boolean(user.isSystemAdmin),
    adminRole: resolveAdminRole(user),
    createdAt: user.createdAt.toISO(),
    deletedAt: user.deletedAt?.toISO() ?? null,
  }
}

export default class AdminUsersService {
  async list(filter: AdminUserListFilter = {}) {
    const q = User.query()
    if (!filter.includeDeleted) {
      q.whereNull('deleted_at')
    }
    if (filter.status) {
      q.where('status', filter.status)
    }
    if (filter.adminRole === 'none') {
      q.whereNull('admin_role').where('is_system_admin', false)
    } else if (filter.adminRole) {
      q.where('admin_role', filter.adminRole)
    }
    if (filter.q?.trim()) {
      const needle = `%${filter.q.trim()}%`
      q.where((sub) => {
        sub
          .whereILike('phone', needle)
          .orWhereILike('email', needle)
          .orWhereILike('first_name', needle)
          .orWhereILike('last_name', needle)
      })
    }

    const sortColMap: Record<NonNullable<AdminUserListFilter['sortBy']>, string> = {
      createdAt: 'created_at',
      registrationSeq: 'registration_seq',
      lastLoginAt: 'last_login_at',
      phone: 'phone',
    }
    const sortCol = sortColMap[filter.sortBy ?? 'createdAt'] ?? 'created_at'
    const sortOrder = filter.sortOrder === 'asc' ? 'asc' : 'desc'
    q.orderBy(sortCol, sortOrder)

    return paginateQuery(q, filter, toSafeUserSummary)
  }

  async get(userId: string) {
    const user = await User.find(userId)
    if (!user) throw AppException.notFound('کاربر پیدا نشد.')

    const [bookingRow, paymentRow, ownedRow, empRow] = await Promise.all([
      Booking.query().where('customer_id', user.id).count('* as total'),
      Payment.query().where('user_id', user.id).count('* as total'),
      Business.query().where('owner_user_id', user.id).whereNull('deleted_at').count('* as total'),
      Employee.query().where('user_id', user.id).whereNull('deleted_at').count('* as total'),
    ])

    return {
      ...toSafeUserSummary(user),
      stats: {
        bookingCount: Number(bookingRow[0]?.$extras.total ?? bookingRow[0]?.$extras.count ?? 0),
        paymentCount: Number(paymentRow[0]?.$extras.total ?? paymentRow[0]?.$extras.count ?? 0),
        ownedBusinessCount: Number(ownedRow[0]?.$extras.total ?? ownedRow[0]?.$extras.count ?? 0),
        employeeProfileCount: Number(empRow[0]?.$extras.total ?? empRow[0]?.$extras.count ?? 0),
      },
    }
  }

  async update(
    actorUser: User,
    targetUserId: string,
    input: AdminUpdateUserInput,
    ctx?: AuditRequestContext
  ) {
    const target = await User.find(targetUserId)
    if (!target) throw AppException.notFound('کاربر پیدا نشد.')

    const beforeState = toSafeUserSummary(target)

    if (input.firstName !== undefined && input.firstName !== null) {
      const err = validateNamePart(input.firstName, 'نام')
      if (err) throw AppException.validation(err, 'firstName')
      target.firstName = normalizeName(input.firstName)
    } else if (input.firstName === null) {
      target.firstName = null
    }

    if (input.lastName !== undefined && input.lastName !== null) {
      const err = validateNamePart(input.lastName, 'نام خانوادگی')
      if (err) throw AppException.validation(err, 'lastName')
      target.lastName = normalizeName(input.lastName)
    } else if (input.lastName === null) {
      target.lastName = null
    }

    if (input.email !== undefined) {
      const cleanEmail = input.email?.trim().toLowerCase() || null
      if (cleanEmail) {
        const conflict = await User.query()
          .where('email', cleanEmail)
          .whereNot('id', target.id)
          .first()
        if (conflict) {
          throw AppException.conflict('EMAIL_IN_USE', 'این ایمیل قبلاً ثبت شده است.', 'email')
        }
      }
      target.email = cleanEmail
    }

    if (input.marketingOptIn !== undefined) {
      target.marketingOptIn = Boolean(input.marketingOptIn)
      target.marketingConsentAt = input.marketingOptIn ? DateTime.now() : null
    }

    if (input.adminRole !== undefined) {
      const actorRole = resolveAdminRole(actorUser)
      if (actorRole !== 'super_admin') {
        throw AppException.forbidden('فقط مدیر ارشد مجاز به تغییر نقش مدیریتی کاربران است.')
      }
      if (target.id === actorUser.id && input.adminRole !== 'super_admin') {
        throw AppException.conflict(
          'SELF_PROTECTION',
          'امکان کاهش سطح دسترسی مدیر ارشد برای حساب خودتان وجود ندارد.'
        )
      }
      target.adminRole = input.adminRole
      target.isSystemAdmin = input.adminRole !== null
    }

    await target.save()
    const afterState = toSafeUserSummary(target)

    await AuditLogger.record({
      actorUserId: actorUser.id,
      action: 'admin.user.update',
      targetType: 'user',
      targetId: target.id,
      beforeState,
      afterState,
      ...ctx,
    })

    return afterState
  }

  async grantAdminByPhone(
    actorUser: User,
    input: {
      phone: string
      adminRole: AdminRole | null
      firstName?: string | null
      lastName?: string | null
    },
    ctx?: AuditRequestContext
  ) {
    const actorRole = resolveAdminRole(actorUser)
    if (actorRole !== 'super_admin') {
      throw AppException.forbidden('فقط مدیر ارشد مجاز به افزودن یا تغییر دسترسی مدیر سیستم است.')
    }

    const phone = normalizeIranianMobile(input.phone)
    if (!phone) {
      throw AppException.validation('شماره موبایل معتبر وارد کنید.', 'phone')
    }

    let firstName: string | null | undefined
    if (input.firstName !== undefined) {
      if (input.firstName === null || input.firstName.trim() === '') {
        firstName = null
      } else {
        const err = validateNamePart(input.firstName, 'نام')
        if (err) throw AppException.validation(err, 'firstName')
        firstName = normalizeName(input.firstName)
      }
    }

    let lastName: string | null | undefined
    if (input.lastName !== undefined) {
      if (input.lastName === null || input.lastName.trim() === '') {
        lastName = null
      } else {
        const err = validateNamePart(input.lastName, 'نام خانوادگی')
        if (err) throw AppException.validation(err, 'lastName')
        lastName = normalizeName(input.lastName)
      }
    }

    let target = await User.query().where('phone', phone).first()
    if (target?.deletedAt) {
      throw AppException.conflict('USER_DELETED', 'این شماره متعلق به حساب حذف‌شده است.')
    }

    const beforeState = target ? toSafeUserSummary(target) : null

    if (target) {
      if (target.id === actorUser.id && input.adminRole !== 'super_admin') {
        throw AppException.conflict(
          'SELF_PROTECTION',
          'امکان کاهش سطح دسترسی مدیر ارشد برای حساب خودتان وجود ندارد.'
        )
      }
      target.adminRole = input.adminRole
      target.isSystemAdmin = input.adminRole !== null
      if (firstName !== undefined) target.firstName = firstName
      if (lastName !== undefined) target.lastName = lastName
      await target.save()
    } else {
      if (input.adminRole === null) {
        throw AppException.notFound('کاربری با این شماره یافت نشد.')
      }
      target = await User.create({
        id: newId(),
        phone,
        firstName: firstName ?? 'مدیر',
        lastName: lastName ?? 'سیستم',
        avatarUrl: null,
        avatarStorageKey: null,
        status: 'active',
        isSystemAdmin: true,
        adminRole: input.adminRole,
        marketingOptIn: false,
      })
    }

    const afterState = toSafeUserSummary(target)
    await AuditLogger.record({
      actorUserId: actorUser.id,
      action: 'admin.user.grant_admin',
      targetType: 'user',
      targetId: target.id,
      payload: { phone, adminRole: input.adminRole },
      beforeState,
      afterState,
      ...ctx,
    })

    return afterState
  }

  async setStatus(
    actorUserId: string,
    targetUserId: string,
    status: UserStatus,
    reason?: string,
    ctx?: AuditRequestContext
  ) {
    if (actorUserId === targetUserId && status !== 'active') {
      throw AppException.conflict(
        'SELF_PROTECTION',
        'امکان تعلیق یا غیرفعال‌سازی حساب کاربری خودتان وجود ندارد.'
      )
    }

    const updated = await db.transaction(async (trx) => {
      const target = await User.query({ client: trx }).where('id', targetUserId).forUpdate().first()
      if (!target) throw AppException.notFound('کاربر پیدا نشد.')
      if (target.deletedAt) {
        throw AppException.conflict('USER_DELETED', 'حساب کاربری حذف‌شده قابل تغییر وضعیت نیست.')
      }

      const beforeState = {
        status: target.status,
        statusReason: target.statusReason,
        suspendedAt: target.suspendedAt?.toISO() ?? null,
      }

      target.status = status
      target.statusReason = reason?.trim() || null
      target.suspendedAt = status === 'suspended' ? DateTime.now() : null
      await target.save()

      if (status !== 'active') {
        await trx.from('auth_access_tokens').where('tokenable_id', target.id).delete()
      }

      await AuditLogger.record(
        {
          actorUserId,
          action: `admin.user.status.${status}`,
          targetType: 'user',
          targetId: target.id,
          payload: { reason: target.statusReason },
          beforeState,
          afterState: {
            status: target.status,
            statusReason: target.statusReason,
            suspendedAt: target.suspendedAt?.toISO() ?? null,
          },
          ...ctx,
        },
        trx
      )

      return target
    })

    return this.get(updated.id)
  }

  async softDelete(actorUserId: string, targetUserId: string, ctx?: AuditRequestContext) {
    if (actorUserId === targetUserId) {
      throw AppException.conflict('SELF_PROTECTION', 'امکان حذف حساب کاربری خودتان وجود ندارد.')
    }

    const target = await User.find(targetUserId)
    if (!target) throw AppException.notFound('کاربر پیدا نشد.')
    if (target.deletedAt) {
      return { deleted: true as const, id: target.id }
    }

    const nowIso = DateTime.now().toUTC().toISO()!
    const liveBooking = await Booking.query()
      .where('customer_id', target.id)
      .whereIn('status', [...bookingConfig.liveStatuses])
      .where('end_at', '>', nowIso)
      .first()
    if (liveBooking) {
      throw AppException.conflict(
        'ACTIVE_BOOKINGS_EXIST',
        'این کاربر نوبت فعال پیش‌رو دارد؛ ابتدا نوبت‌ها را لغو کنید.'
      )
    }

    const activeBusiness = await Business.query()
      .where('owner_user_id', target.id)
      .whereNull('deleted_at')
      .whereIn('status', ['active', 'pending_review'])
      .first()
    if (activeBusiness) {
      throw AppException.conflict(
        'ACTIVE_BUSINESS_OWNED',
        'این کاربر مالک کسب‌وکار فعال است؛ ابتدا کسب‌وکار را منتقل یا تعلیق کنید.'
      )
    }

    const beforeState = toSafeUserSummary(target)
    const anonymizedPhone = `d${createHash('sha256').update(target.id).digest('hex').slice(0, 10)}`

    await db.transaction(async (trx) => {
      await trx.from('auth_access_tokens').where('tokenable_id', target.id).delete()
      await trx.from('favorites').where('user_id', target.id).delete()
      await trx.from('otp_challenges').where('phone', target.phone).delete()
      await Employee.query({ client: trx }).where('user_id', target.id).update({ userId: null })
      await BusinessMember.query({ client: trx }).where('user_id', target.id).delete()

      await User.query({ client: trx }).where('id', target.id).update({
        phone: anonymizedPhone,
        email: null,
        firstName: 'کاربر',
        lastName: 'حذف‌شده',
        avatarUrl: null,
        avatarStorageKey: null,
        status: 'inactive',
        isSystemAdmin: false,
        adminRole: null,
        deletedAt: DateTime.now().toSQL(),
      })

      await AuditLogger.record(
        {
          actorUserId,
          action: 'admin.user.delete',
          targetType: 'user',
          targetId: target.id,
          beforeState,
          afterState: { deleted: true, status: 'inactive' },
          ...ctx,
        },
        trx
      )
    })

    return { deleted: true as const, id: target.id }
  }

  async listActivity(userId: string, filter: PaginationInput & { eventType?: string } = {}) {
    const user = await User.find(userId)
    if (!user) throw AppException.notFound('کاربر پیدا نشد.')

    const q = UserActivityEvent.query().where('user_id', user.id).orderBy('created_at', 'desc')
    if (filter.eventType) {
      q.where('event_type', filter.eventType)
    }
    return paginateQuery(q, filter, (e) => ({
      id: e.id,
      userId: e.userId,
      sessionId: e.sessionId,
      eventType: e.eventType,
      entityType: e.entityType,
      entityId: e.entityId,
      metadata: e.metadata,
      platform: e.platform,
      appVersion: e.appVersion,
      ipAddress: e.ipAddress,
      createdAt: e.createdAt.toISO(),
    }))
  }

  async listBookings(userId: string, pagination: PaginationInput = {}) {
    const user = await User.find(userId)
    if (!user) throw AppException.notFound('کاربر پیدا نشد.')
    const q = Booking.query().where('customer_id', user.id).orderBy('start_at', 'desc')
    const result = await paginateQuery(q, pagination)
    const bizIds = [...new Set(result.items.map((b) => b.businessId))]
    const businesses = bizIds.length ? await Business.query().whereIn('id', bizIds) : []
    const bizMap = new Map(businesses.map((b) => [b.id, b.name]))

    return {
      items: result.items.map((b) => ({
        id: b.id,
        businessId: b.businessId,
        businessName: bizMap.get(b.businessId) ?? 'کسب‌وکار',
        serviceName: b.serviceNameSnapshot,
        start: b.startAt.toUTC().toISO(),
        end: b.endAt.toUTC().toISO(),
        status: b.status,
        paymentStatus: b.paymentStatus,
        price: b.priceToman,
        createdAt: b.createdAt.toISO(),
      })),
      meta: result.meta,
    }
  }

  async listPayments(userId: string, pagination: PaginationInput = {}) {
    const user = await User.find(userId)
    if (!user) throw AppException.notFound('کاربر پیدا نشد.')
    const q = Payment.query().where('user_id', user.id).orderBy('created_at', 'desc')
    return paginateQuery(q, pagination, (p) => ({
      id: p.id,
      bookingId: p.bookingId,
      amount: p.amountToman,
      status: p.status,
      refId: p.refId,
      paidAt: p.paidAt?.toISO() ?? null,
      createdAt: p.createdAt.toISO(),
    }))
  }
}
