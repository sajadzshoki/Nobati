import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import Discount, { type DiscountScopeType, type DiscountType } from '#models/discount'
import DiscountRedemption from '#models/discount_redemption'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export function calculateDiscountAmount(
  discount: { type: DiscountType; value: number; maxDiscountToman: number | null },
  orderAmountToman: number
): number {
  if (orderAmountToman <= 0) return 0
  let raw = 0
  if (discount.type === 'percent') {
    const pct = Math.min(100, Math.max(0, discount.value))
    raw = Math.floor((orderAmountToman * pct) / 100)
    if (discount.maxDiscountToman !== null && discount.maxDiscountToman > 0) {
      raw = Math.min(raw, discount.maxDiscountToman)
    }
  } else {
    raw = Math.max(0, discount.value)
  }
  return Math.min(orderAmountToman, Math.max(0, raw))
}

export interface DiscountInput {
  code: string
  title: string
  type: DiscountType
  value: number
  maxDiscountToman?: number | null
  minOrderToman?: number
  usageLimitTotal?: number | null
  usageLimitPerUser?: number
  scopeType?: DiscountScopeType
  scopeId?: string | null
  startsAt?: string | null
  endsAt?: string | null
  isActive?: boolean
}

export default class DiscountService {
  async list(filter: PaginationInput & { q?: string; isActive?: boolean } = {}) {
    const q = Discount.query().whereNull('deleted_at').orderBy('created_at', 'desc')
    if (filter.isActive !== undefined) q.where('is_active', filter.isActive)
    if (filter.q?.trim()) {
      const needle = `%${filter.q.trim()}%`
      q.where((sub) => {
        sub.whereILike('code', needle).orWhereILike('title', needle)
      })
    }
    return paginateQuery(q, filter, (d) => this.serialize(d))
  }

  async create(actorUserId: string, input: DiscountInput, ctx?: AuditRequestContext) {
    const code = input.code.trim().toUpperCase()
    const clash = await Discount.query().where('code', code).whereNull('deleted_at').first()
    if (clash) throw AppException.conflict('CODE_IN_USE', 'این کد تخفیف قبلاً ثبت شده است.', 'code')

    const created = await Discount.create({
      id: newId(),
      code,
      title: input.title.trim(),
      type: input.type,
      value: input.value,
      maxDiscountToman: input.maxDiscountToman ?? null,
      minOrderToman: input.minOrderToman ?? 0,
      usageLimitTotal: input.usageLimitTotal ?? null,
      usageLimitPerUser: input.usageLimitPerUser ?? 1,
      usedCount: 0,
      scopeType: input.scopeType ?? 'global',
      scopeId: input.scopeId ?? null,
      startsAt: input.startsAt ? DateTime.fromISO(input.startsAt) : null,
      endsAt: input.endsAt ? DateTime.fromISO(input.endsAt) : null,
      isActive: input.isActive ?? true,
      deletedAt: null,
    })

    await AuditLogger.record({
      actorUserId,
      action: 'admin.discount.create',
      targetType: 'discount',
      targetId: created.id,
      afterState: this.serialize(created),
      ...ctx,
    })
    return this.serialize(created)
  }

  async update(
    actorUserId: string,
    id: string,
    input: Partial<DiscountInput>,
    ctx?: AuditRequestContext
  ) {
    const discount = await Discount.query().where('id', id).whereNull('deleted_at').first()
    if (!discount) throw AppException.notFound('کد تخفیف پیدا نشد.')

    const beforeState = this.serialize(discount)
    if (input.code !== undefined) {
      const code = input.code.trim().toUpperCase()
      const clash = await Discount.query()
        .where('code', code)
        .whereNot('id', discount.id)
        .whereNull('deleted_at')
        .first()
      if (clash)
        throw AppException.conflict('CODE_IN_USE', 'این کد تخفیف قبلاً ثبت شده است.', 'code')
      discount.code = code
    }
    if (input.title !== undefined) discount.title = input.title.trim()
    if (input.type !== undefined) discount.type = input.type
    if (input.value !== undefined) discount.value = input.value
    if (input.maxDiscountToman !== undefined) discount.maxDiscountToman = input.maxDiscountToman
    if (input.minOrderToman !== undefined) discount.minOrderToman = input.minOrderToman
    if (input.usageLimitTotal !== undefined) discount.usageLimitTotal = input.usageLimitTotal
    if (input.usageLimitPerUser !== undefined) discount.usageLimitPerUser = input.usageLimitPerUser
    if (input.scopeType !== undefined) discount.scopeType = input.scopeType
    if (input.scopeId !== undefined) discount.scopeId = input.scopeId
    if (input.startsAt !== undefined) {
      discount.startsAt = input.startsAt ? DateTime.fromISO(input.startsAt) : null
    }
    if (input.endsAt !== undefined) {
      discount.endsAt = input.endsAt ? DateTime.fromISO(input.endsAt) : null
    }
    if (input.isActive !== undefined) discount.isActive = input.isActive

    await discount.save()
    await AuditLogger.record({
      actorUserId,
      action: 'admin.discount.update',
      targetType: 'discount',
      targetId: discount.id,
      beforeState,
      afterState: this.serialize(discount),
      ...ctx,
    })
    return this.serialize(discount)
  }

  async softDelete(actorUserId: string, id: string, ctx?: AuditRequestContext) {
    const discount = await Discount.query().where('id', id).whereNull('deleted_at').first()
    if (!discount) throw AppException.notFound('کد تخفیف پیدا نشد.')
    discount.isActive = false
    discount.deletedAt = DateTime.now()
    await discount.save()
    await AuditLogger.record({
      actorUserId,
      action: 'admin.discount.delete',
      targetType: 'discount',
      targetId: discount.id,
      ...ctx,
    })
    return { deleted: true as const, id: discount.id }
  }

  async validateForOrder(
    userId: string,
    rawCode: string,
    ctx: { amountToman: number; categoryId?: string; businessId?: string; serviceId?: string },
    trx?: TransactionClientContract
  ) {
    const code = rawCode.trim().toUpperCase()
    const q = Discount.query(trx ? { client: trx } : undefined)
      .where('code', code)
      .whereNull('deleted_at')
    if (trx) q.forUpdate()
    const discount = await q.first()
    if (!discount || !discount.isActive) {
      throw AppException.validation('کد تخفیف معتبر یا فعال نیست.', 'discountCode')
    }

    const now = DateTime.now()
    if (discount.startsAt && discount.startsAt > now) {
      throw AppException.validation(
        'زمان استفاده از این کد تخفیف هنوز شروع نشده است.',
        'discountCode'
      )
    }
    if (discount.endsAt && discount.endsAt < now) {
      throw AppException.validation(
        'مهلت استفاده از این کد تخفیف به پایان رسیده است.',
        'discountCode'
      )
    }
    if (ctx.amountToman < discount.minOrderToman) {
      throw AppException.validation(
        `حداقل مبلغ سفارش برای این کد ${discount.minOrderToman.toLocaleString('fa-IR')} تومان است.`,
        'discountCode'
      )
    }
    if (discount.scopeType === 'category' && discount.scopeId !== ctx.categoryId) {
      throw AppException.validation(
        'این کد برای دسته‌بندی این کسب‌وکار معتبر نیست.',
        'discountCode'
      )
    }
    if (discount.scopeType === 'business' && discount.scopeId !== ctx.businessId) {
      throw AppException.validation('این کد برای این کسب‌وکار معتبر نیست.', 'discountCode')
    }
    if (discount.scopeType === 'service' && discount.scopeId !== ctx.serviceId) {
      throw AppException.validation('این کد برای این سرویس معتبر نیست.', 'discountCode')
    }
    if (discount.usageLimitTotal !== null && discount.usedCount >= discount.usageLimitTotal) {
      throw AppException.conflict('DISCOUNT_EXHAUSTED', 'ظرفیت کلی این کد تخفیف تکمیل شده است.')
    }

    const userCountRows = await DiscountRedemption.query(trx ? { client: trx } : undefined)
      .where('discount_id', discount.id)
      .where('user_id', userId)
      .count('* as total')
    const userCount = Number(
      userCountRows[0]?.$extras.total ?? userCountRows[0]?.$extras.count ?? 0
    )
    if (userCount >= discount.usageLimitPerUser) {
      throw AppException.conflict(
        'DISCOUNT_USER_LIMIT',
        'سقف استفادهٔ شما از این کد تخفیف پر شده است.'
      )
    }

    const discountAmountToman = calculateDiscountAmount(discount, ctx.amountToman)
    return {
      discount,
      discountAmountToman,
      finalAmountToman: Math.max(0, ctx.amountToman - discountAmountToman),
    }
  }

  async redeemInTransaction(
    trx: TransactionClientContract,
    discount: Discount,
    userId: string,
    bookingId: string,
    discountAmountToman: number
  ) {
    discount.useTransaction(trx)
    discount.usedCount += 1
    await discount.save()

    await DiscountRedemption.create(
      {
        id: newId(),
        discountId: discount.id,
        userId,
        bookingId,
        discountAmountToman,
      },
      { client: trx }
    )
  }

  async expireIfUnused(trx: TransactionClientContract, bookingId: string) {
    await db
      .from('discount_redemptions')
      .useTransaction(trx)
      .where('booking_id', bookingId)
      .delete()
  }

  serialize(d: Discount) {
    return {
      id: d.id,
      code: d.code,
      title: d.title,
      type: d.type,
      value: d.value,
      maxDiscountToman: d.maxDiscountToman,
      minOrderToman: d.minOrderToman,
      usageLimitTotal: d.usageLimitTotal,
      usageLimitPerUser: d.usageLimitPerUser,
      usedCount: d.usedCount,
      scopeType: d.scopeType,
      scopeId: d.scopeId,
      startsAt: d.startsAt?.toISO() ?? null,
      endsAt: d.endsAt?.toISO() ?? null,
      isActive: Boolean(d.isActive),
      createdAt: d.createdAt.toISO(),
    }
  }
}
