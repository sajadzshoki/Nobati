import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Business from '#models/business'
import AdminAuditEvent from '#models/admin_audit_event'
import Payment from '#models/payment'
import PaymentRefundAction from '#models/payment_refund_action'
import Booking from '#models/booking'
import User from '#models/user'
import Employee from '#models/employee'
import { newId } from '#utils/id'
import AppException from '#exceptions/app_exception'
import { getPaymentGateway } from '#services/payments/zarinpal_gateway'
import { toOwnedBusinessDto } from '#transformers/domain_transformers'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'
import { paginateQuery, type PaginationInput } from '#utils/pagination'

export type ReviewDecision = 'approve' | 'reject'

export default class AdminService {
  async listBusinessesForReview(
    status: 'pending_review' | 'suspended' | 'active' = 'pending_review'
  ) {
    const rows = await Business.query()
      .where('status', status)
      .whereNull('deleted_at')
      .orderBy('created_at', 'asc')
      .limit(100)
    return rows.map((b) => toOwnedBusinessDto(b))
  }

  async listBusinessesPaginated(
    status: 'pending_review' | 'suspended' | 'active' = 'pending_review',
    pagination: PaginationInput = {}
  ) {
    const q = Business.query()
      .where('status', status)
      .whereNull('deleted_at')
      .orderBy('created_at', 'asc')
    return paginateQuery(q, pagination, (b) => toOwnedBusinessDto(b))
  }

  async reviewBusiness(
    actorUserId: string,
    businessId: string,
    decision: ReviewDecision,
    note?: string,
    ctx?: AuditRequestContext
  ) {
    const business = await Business.query().where('id', businessId).whereNull('deleted_at').first()
    if (!business) throw AppException.notFound('کسب‌وکار پیدا نشد.')

    if (decision === 'approve') {
      if (business.status === 'active') {
        return toOwnedBusinessDto(business)
      }
      if (business.status !== 'pending_review' && business.status !== 'suspended') {
        throw AppException.conflict('INVALID_STATUS', 'این کسب‌وکار قابل تأیید نیست.')
      }
      const beforeState = { status: business.status, isVerified: business.isVerified }
      business.status = 'active'
      business.isVerified = true
      await business.save()
      await AuditLogger.record({
        actorUserId,
        action: 'business.approve',
        targetType: 'business',
        targetId: business.id,
        payload: { note: note ?? null, previousStatus: beforeState.status, nextStatus: 'active' },
        beforeState,
        afterState: { status: business.status, isVerified: business.isVerified },
        ...ctx,
      })
      return toOwnedBusinessDto(business)
    }

    if (business.status === 'suspended') {
      return toOwnedBusinessDto(business)
    }
    const beforeState = { status: business.status, isVerified: business.isVerified }
    business.status = 'suspended'
    business.isVerified = false
    await business.save()
    await AuditLogger.record({
      actorUserId,
      action: 'business.reject',
      targetType: 'business',
      targetId: business.id,
      payload: { note: note ?? null, previousStatus: beforeState.status, nextStatus: 'suspended' },
      beforeState,
      afterState: { status: business.status, isVerified: business.isVerified },
      ...ctx,
    })
    return toOwnedBusinessDto(business)
  }

  async listNeedsRefundPayments() {
    const rows = await Payment.query()
      .where('status', 'needs_refund')
      .orderBy('paid_at', 'asc')
      .limit(100)
    return Promise.all(rows.map((p) => this.paymentOpsDto(p)))
  }

  async getPaymentOps(paymentId: string) {
    const payment = await Payment.find(paymentId)
    if (!payment) throw AppException.notFound('پرداخت پیدا نشد.')
    return this.paymentOpsDto(payment)
  }

  /**
   * Attempt a gateway refund. Payment status becomes `refunded` only when
   * the gateway returns ok. Failures are recorded as actions without changing
   * status away from `needs_refund`.
   */
  async attemptRefund(
    actorUserId: string,
    paymentId: string,
    note?: string,
    ctx?: AuditRequestContext
  ) {
    const payment = await Payment.find(paymentId)
    if (!payment) throw AppException.notFound('پرداخت پیدا نشد.')
    if (payment.status === 'refunded') {
      return this.paymentOpsDto(payment)
    }
    if (payment.status !== 'needs_refund' && payment.status !== 'paid') {
      throw AppException.conflict(
        'INVALID_STATUS',
        'فقط پرداخت‌های موفق یا نیازمند استرداد قابل استردادند.'
      )
    }

    await PaymentRefundAction.create({
      id: newId(),
      paymentId: payment.id,
      actorUserId,
      actionType: 'refund_attempt',
      note: note ?? null,
      gatewayPayload: null,
    })

    const gateway = getPaymentGateway()
    const result = await gateway.refundPayment({
      authority: payment.authority,
      amountRial: payment.amountRial,
      refId: payment.refId,
    })

    if (!result.ok) {
      await PaymentRefundAction.create({
        id: newId(),
        paymentId: payment.id,
        actorUserId,
        actionType: 'gateway_failure',
        note: note ?? null,
        gatewayPayload: result.raw ?? { ok: false },
      })
      await AuditLogger.record({
        actorUserId,
        action: 'payment.refund_failed',
        targetType: 'payment',
        targetId: payment.id,
        payload: { note: note ?? null, gateway: result.raw ?? null },
        beforeState: { status: payment.status },
        afterState: { status: payment.status },
        ...ctx,
      })
      throw AppException.conflict(
        'REFUND_GATEWAY_FAILED',
        'درگاه استرداد را تأیید نکرد؛ وضعیت پرداخت تغییر نکرد.'
      )
    }

    await db.transaction(async (trx) => {
      const locked = await Payment.query({ client: trx })
        .where('id', payment.id)
        .forUpdate()
        .firstOrFail()
      if (locked.status === 'refunded') return
      const beforeStatus = locked.status
      locked.status = 'refunded'
      locked.metadata = {
        ...((locked.metadata as object) ?? {}),
        refundRef: result.refundRef ?? null,
        refundedAt: DateTime.now().toISO(),
        refundedBy: actorUserId,
      }
      await locked.save()

      const booking = await Booking.find(locked.bookingId, { client: trx })
      if (booking && booking.paymentStatus !== 'refunded') {
        booking.paymentStatus = 'refunded'
        await booking.save()
      }

      await PaymentRefundAction.create(
        {
          id: newId(),
          paymentId: locked.id,
          actorUserId,
          actionType: 'gateway_success',
          note: note ?? null,
          gatewayPayload: { refundRef: result.refundRef ?? null, ...(result.raw ?? {}) },
        },
        { client: trx }
      )
      await AuditLogger.record(
        {
          actorUserId,
          action: 'payment.refunded',
          targetType: 'payment',
          targetId: locked.id,
          payload: { note: note ?? null, refundRef: result.refundRef ?? null },
          beforeState: { status: beforeStatus },
          afterState: { status: locked.status, refundRef: result.refundRef ?? null },
          ...ctx,
        },
        trx
      )
    })

    await payment.refresh()
    return this.paymentOpsDto(payment)
  }

  /** Ops note only — never marks payment refunded. */
  async addRefundNote(
    actorUserId: string,
    paymentId: string,
    note: string,
    ctx?: AuditRequestContext
  ) {
    const payment = await Payment.find(paymentId)
    if (!payment) throw AppException.notFound('پرداخت پیدا نشد.')
    if (!note.trim()) throw AppException.validation('یادداشت الزامی است.', 'note')

    const cleanNote = note.trim().slice(0, 500)
    await PaymentRefundAction.create({
      id: newId(),
      paymentId: payment.id,
      actorUserId,
      actionType: 'note',
      note: cleanNote,
      gatewayPayload: null,
    })
    await AuditLogger.record({
      actorUserId,
      action: 'payment.refund_note',
      targetType: 'payment',
      targetId: payment.id,
      payload: { note: cleanNote },
      beforeState: { status: payment.status },
      afterState: { status: payment.status },
      ...ctx,
    })
    return this.paymentOpsDto(payment)
  }

  async getOverview() {
    const [
      usersTotal,
      usersActive,
      businessesTotal,
      businessesActive,
      businessesPending,
      employeesTotal,
      bookingsTotal,
      bookingsPending,
      paymentsPaid,
      paymentsNeedsRefund,
      pendingBusinesses,
      needsRefundPayments,
    ] = await Promise.all([
      User.query().whereNull('deleted_at').count('* as total'),
      User.query().whereNull('deleted_at').where('status', 'active').count('* as total'),
      Business.query().whereNull('deleted_at').count('* as total'),
      Business.query().whereNull('deleted_at').where('status', 'active').count('* as total'),
      Business.query()
        .whereNull('deleted_at')
        .where('status', 'pending_review')
        .count('* as total'),
      Employee.query().whereNull('deleted_at').count('* as total'),
      Booking.query().count('* as total'),
      Booking.query().where('status', 'pending').count('* as total'),
      Payment.query().where('status', 'paid').count('* as total'),
      Payment.query().where('status', 'needs_refund').count('* as total'),
      Business.query()
        .whereNull('deleted_at')
        .where('status', 'pending_review')
        .orderBy('created_at', 'asc')
        .limit(5),
      Payment.query().where('status', 'needs_refund').orderBy('paid_at', 'asc').limit(5),
    ])

    const num = (rows: { $extras: Record<string, unknown> }[]) =>
      Number(rows[0]?.$extras.total ?? rows[0]?.$extras.count ?? 0)

    return {
      kpis: {
        usersTotal: num(usersTotal),
        usersActive: num(usersActive),
        businessesTotal: num(businessesTotal),
        businessesActive: num(businessesActive),
        businessesPending: num(businessesPending),
        employeesTotal: num(employeesTotal),
        bookingsTotal: num(bookingsTotal),
        bookingsPending: num(bookingsPending),
        paymentsPaid: num(paymentsPaid),
        paymentsNeedsRefund: num(paymentsNeedsRefund),
      },
      pendingBusinesses: pendingBusinesses.map((b) => toOwnedBusinessDto(b)),
      needsRefundPayments: await Promise.all(needsRefundPayments.map((p) => this.paymentOpsDto(p))),
    }
  }

  async listAudit(targetType?: string, targetId?: string) {
    const q = AdminAuditEvent.query().orderBy('created_at', 'desc').limit(100)
    if (targetType) q.where('target_type', targetType)
    if (targetId) q.where('target_id', targetId)
    const rows = await q
    return rows.map((e) => this.serializeAuditEvent(e))
  }

  async listAuditPaginated(
    filters: {
      actorUserId?: string
      action?: string
      targetType?: string
      targetId?: string
      dateFrom?: string
      dateTo?: string
      q?: string
    } & PaginationInput = {}
  ) {
    const q = AdminAuditEvent.query().orderBy('created_at', 'desc')
    if (filters.actorUserId) q.where('actor_user_id', filters.actorUserId)
    if (filters.action) q.whereILike('action', `%${filters.action}%`)
    if (filters.targetType) q.where('target_type', filters.targetType)
    if (filters.targetId) q.where('target_id', filters.targetId)
    if (filters.dateFrom) {
      const dt = DateTime.fromISO(filters.dateFrom, { zone: 'Asia/Tehran' })
      if (dt.isValid) q.where('created_at', '>=', dt.startOf('day').toUTC().toISO()!)
    }
    if (filters.dateTo) {
      const dt = DateTime.fromISO(filters.dateTo, { zone: 'Asia/Tehran' })
      if (dt.isValid) q.where('created_at', '<=', dt.endOf('day').toUTC().toISO()!)
    }
    if (filters.q?.trim()) {
      const needle = `%${filters.q.trim()}%`
      q.where((sub) => {
        sub
          .whereILike('action', needle)
          .orWhereILike('target_type', needle)
          .orWhereILike('target_id', needle)
          .orWhereILike('actor_user_id', needle)
      })
    }
    return paginateQuery(q, filters, (e) => this.serializeAuditEvent(e))
  }

  private serializeAuditEvent(e: AdminAuditEvent) {
    return {
      id: e.id,
      actorUserId: e.actorUserId,
      action: e.action,
      targetType: e.targetType,
      targetId: e.targetId,
      payload: e.payload,
      beforeState: e.beforeState ?? null,
      afterState: e.afterState ?? null,
      actorIp: e.actorIp ?? null,
      userAgent: e.userAgent ?? null,
      requestId: e.requestId ?? null,
      createdAt: e.createdAt.toISO(),
    }
  }

  private async paymentOpsDto(payment: Payment) {
    const actions = await PaymentRefundAction.query()
      .where('payment_id', payment.id)
      .orderBy('created_at', 'asc')
    return {
      id: payment.id,
      bookingId: payment.bookingId,
      userId: payment.userId,
      amount: payment.amountToman,
      status: payment.status,
      authority: payment.authority,
      refId: payment.refId,
      paidAt: payment.paidAt?.toISO() ?? null,
      metadata: payment.metadata,
      actions: actions.map((a) => ({
        id: a.id,
        actionType: a.actionType,
        note: a.note,
        gatewayPayload: a.gatewayPayload,
        actorUserId: a.actorUserId,
        createdAt: a.createdAt.toISO(),
      })),
    }
  }
}
