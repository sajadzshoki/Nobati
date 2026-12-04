import { DateTime } from 'luxon'
import env from '#start/env'
import db from '@adonisjs/lucid/services/db'
import Payment from '#models/payment'
import PaymentEvent from '#models/payment_event'
import Booking from '#models/booking'
import bookingConfig from '#config/booking'
import { newId } from '#utils/id'
import AppException from '#exceptions/app_exception'
import ActivityService from '#services/analytics/activity_service'
import {
  getPaymentGateway,
  FakeZarinpalGateway,
  ZarinpalGateway,
  resetPaymentGatewayForTests,
  type PaymentGateway,
} from '#services/payments/zarinpal_gateway'

// Re-exported for backwards compatibility — the gateway implementations now
// live in `zarinpal_gateway.ts`, but existing imports (incl. tests) reach
// them via this module.
export {
  getPaymentGateway,
  FakeZarinpalGateway,
  ZarinpalGateway,
  resetPaymentGatewayForTests,
  type PaymentGateway,
}

export default class PaymentService {
  async initiate(
    userId: string,
    bookingId: string,
    idempotencyKey: string,
    options?: { returnClient?: 'web' | 'native' }
  ) {
    const existing = await Payment.query()
      .where('user_id', userId)
      .where('idempotency_key', idempotencyKey)
      .first()
    if (existing) {
      if (existing.bookingId !== bookingId) {
        throw AppException.conflict(
          'IDEMPOTENCY_CONFLICT',
          'کلید ایدمپوتنسی قبلاً برای نوبت دیگری استفاده شده است.'
        )
      }
      return this.toDto(existing, await this.paymentUrlFor(existing))
    }

    const booking = await Booking.find(bookingId)
    this.assertBookingPayable(booking, userId)

    const active = await Payment.query()
      .where('booking_id', booking.id)
      .whereIn('status', ['initiated', 'redirecting'])
      .first()
    if (active) {
      return this.toDto(active, await this.paymentUrlFor(active))
    }

    const returnClient = options?.returnClient === 'native' ? 'native' : 'web'
    const amountToman = booking.priceToman
    const amountRial = amountToman * 10
    const callbackUrl =
      env.get('ZARINPAL_CALLBACK_URL') || 'http://127.0.0.1:3333/payments/zarinpal/callback'
    const gateway = getPaymentGateway()
    const requested = await gateway.requestPayment({
      amountRial,
      description: `nobati booking ${booking.id}`,
      callbackUrl,
      metadata: { bookingId: booking.id },
    })

    const payment = await db.transaction(async (trx) => {
      const lockedBooking = await Booking.query({ client: trx })
        .where('id', bookingId)
        .forUpdate()
        .first()
      this.assertBookingPayable(lockedBooking, userId)

      const raceIdem = await Payment.query({ client: trx })
        .where('user_id', userId)
        .where('idempotency_key', idempotencyKey)
        .first()
      if (raceIdem) {
        if (raceIdem.bookingId !== bookingId) {
          throw AppException.conflict(
            'IDEMPOTENCY_CONFLICT',
            'کلید ایدمپوتنسی قبلاً برای نوبت دیگری استفاده شده است.'
          )
        }
        return raceIdem
      }

      const raceActive = await Payment.query({ client: trx })
        .where('booking_id', lockedBooking.id)
        .whereIn('status', ['initiated', 'redirecting'])
        .first()
      if (raceActive) {
        return raceActive
      }

      const row = await Payment.create(
        {
          id: newId(),
          bookingId: lockedBooking.id,
          userId,
          amountToman: lockedBooking.priceToman,
          amountRial: lockedBooking.priceToman * 10,
          authority: requested.authority,
          refId: null,
          status: 'redirecting',
          gateway: 'zarinpal',
          idempotencyKey,
          paidAt: null,
          expiresAt:
            lockedBooking.holdExpiresAt ??
            DateTime.now().plus({ minutes: bookingConfig.pendingHoldMinutes }),
          metadata: { returnClient },
        },
        { client: trx }
      )
      await PaymentEvent.create(
        {
          id: newId(),
          paymentId: row.id,
          eventType: 'initiated',
          idempotencyKey: `init:${row.id}`,
          payload: { authority: requested.authority, returnClient },
        },
        { client: trx }
      )
      lockedBooking.paymentStatus = 'pending'
      await lockedBooking.save()
      return row
    })

    await ActivityService.recordSafe({
      userId,
      eventType: 'payment.initiated',
      entityType: 'payment',
      entityId: payment.id,
      metadata: {
        bookingId: payment.bookingId,
        amountToman: payment.amountToman,
        returnClient,
      },
    })

    return this.toDto(payment, await this.paymentUrlFor(payment))
  }

  private assertBookingPayable(
    booking: Booking | null,
    userId: string
  ): asserts booking is Booking {
    if (!booking || booking.customerId !== userId) {
      throw AppException.notFound('نوبت برای پرداخت پیدا نشد.')
    }
    if (booking.paymentStatus === 'paid') {
      throw AppException.conflict('ALREADY_PAID', 'این نوبت قبلاً پرداخت شده است.')
    }
    if (booking.status !== 'pending' || booking.paymentStatus !== 'pending') {
      throw AppException.conflict('INVALID_STATUS', 'این نوبت در وضعیت قابل پرداخت نیست.')
    }
    if (booking.holdExpiresAt && booking.holdExpiresAt < DateTime.now()) {
      throw AppException.conflict('HOLD_EXPIRED', 'مهلت پرداخت این نوبت تمام شده است.')
    }
    if (booking.priceToman <= 0) {
      throw AppException.validation('مبلغ نوبت برای پرداخت آنلاین نامعتبر است.', 'bookingId')
    }
  }

  /**
   * Build post-verify redirect for the browser/app.
   * Only an opaque payment id (`rid`) is included — never gateway Status/Authority.
   */
  buildClientReturnUrl(payment: { id: string; metadata: unknown }): string | null {
    const meta = (payment.metadata ?? {}) as { returnClient?: string }
    const rid = encodeURIComponent(payment.id)
    if (meta.returnClient === 'native') {
      const deep = env.get('APP_DEEP_LINK_BASE') || 'nobati://'
      const base = deep.replace(/\/?$/, '')
      // nobati://payments/return?rid=…
      return `${base}/payments/return?rid=${rid}`
    }
    const frontend = env.get('FRONTEND_URL')
    if (!frontend) return null
    const url = new URL('/payments/return', frontend.replace(/\/$/, ''))
    url.searchParams.set('rid', payment.id)
    return url.toString()
  }

  /**
   * HTML bridge for Custom Tabs / external browsers that cannot follow a raw
   * 302 to a custom scheme (`nobati://`). User tap + JS location.replace both
   * hand off to the installed app.
   */
  buildNativeReturnHtml(deepLink: string): string {
    const safeHref = deepLink.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
    const safeJs = deepLink.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/</g, '\\u003c')
    return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>بازگشت به نوبتی</title>
  <style>
    body { font-family: sans-serif; max-width: 28rem; margin: 2rem auto; padding: 0 1rem; text-align: center; }
    a.btn { display: inline-block; margin-top: 1.25rem; padding: 0.9rem 1.4rem; border-radius: 0.75rem;
            background: #0d9488; color: #fff; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  <h1>پرداخت ثبت شد</h1>
  <p>در حال بازگشت به اپلیکیشن نوبتی…</p>
  <p><a class="btn" id="open" href="${safeHref}">بازگشت به نوبتی</a></p>
  <script>
    (function () {
      var target = '${safeJs}';
      try { window.location.replace(target); } catch (e) {}
      setTimeout(function () {
        try { window.location.href = target; } catch (e2) {}
      }, 400);
    })();
  </script>
</body>
</html>`
  }

  async handleCallback(authority: string, status: string) {
    const payment = await Payment.findBy('authority', authority)
    if (!payment) throw AppException.notFound('پرداخت پیدا نشد.')

    const eventKey = `callback:${authority}:${status}`
    const prior = await PaymentEvent.findBy('idempotency_key', eventKey)
    if (prior) {
      return this.toDto(payment)
    }

    try {
      await PaymentEvent.create({
        id: newId(),
        paymentId: payment.id,
        eventType: 'callback',
        idempotencyKey: eventKey,
        payload: { status },
      })
    } catch {
      await payment.refresh()
      return this.toDto(payment)
    }

    const gateway = getPaymentGateway()
    const isFakeMode =
      env.get('NODE_ENV') !== 'production' &&
      (env.get('ZARINPAL_DRIVER') === 'fake' || gateway instanceof FakeZarinpalGateway)

    if (isFakeMode && status === 'VERIFY_FAIL' && gateway instanceof FakeZarinpalGateway) {
      gateway.markVerifyFail(authority)
      return this.verify(payment.id, payment.userId, true)
    }

    if (isFakeMode && status === 'NEEDS_REFUND') {
      const bookingRow = await Booking.find(payment.bookingId)
      if (bookingRow && bookingRow.status === 'pending') {
        bookingRow.holdExpiresAt = DateTime.now().minus({ minutes: 5 })
        await bookingRow.save()
      }
      return this.verify(payment.id, payment.userId, true)
    }

    if (status !== 'OK') {
      const booking = await Booking.find(payment.bookingId)
      const holdStillValid = Boolean(
        booking &&
        booking.status === 'pending' &&
        booking.holdExpiresAt &&
        booking.holdExpiresAt > DateTime.now()
      )
      if (holdStillValid) {
        return this.failPaymentKeepHold(payment)
      }
      return this.failPayment(payment, 'failed')
    }
    return this.verify(payment.id, payment.userId, true)
  }

  /**
   * Order of operations (see docs/API-IMPLEMENTATION.md):
   *  1. Already settled (paid / needs_refund / failed / expired / cancelled) → idempotent return.
   *  2. Prior verify event for this authority → idempotent return.
   *  3. Call `gateway.verifyPayment` — the source of truth for whether money moved.
   *  4. Gateway says not ok → `failPayment('failed')`.
   *  5. Gateway says ok → money is captured. If the booking can still be
   *     confirmed (pending, hold not expired) → paid + booking confirmed.
   *     Otherwise the booking is not confirmable but the money is real →
   *     `needs_refund` (never silently downgraded to `expired`/`failed`).
   */
  async verify(paymentId: string, userId: string, fromCallback = false) {
    const payment = await Payment.find(paymentId)
    if (!payment || (!fromCallback && payment.userId !== userId)) {
      throw AppException.notFound('پرداخت پیدا نشد.')
    }

    // 1. Idempotent — already settled one way or another.
    if (
      payment.status === 'paid' ||
      payment.status === 'needs_refund' ||
      payment.status === 'failed' ||
      payment.status === 'expired' ||
      payment.status === 'cancelled' ||
      payment.status === 'refunded'
    ) {
      return this.toDto(payment)
    }

    // 2. Idempotent — a verify event for this authority already ran.
    const verifyKey = `verify:${payment.authority}`
    const priorVerify = await PaymentEvent.findBy('idempotency_key', verifyKey)
    if (priorVerify) {
      await payment.refresh()
      return this.toDto(payment)
    }

    // 3. Ask the gateway — never infer capture state from local booking state.
    const gateway = getPaymentGateway()
    const result = await gateway.verifyPayment({
      authority: payment.authority,
      amountRial: payment.amountRial,
    })

    try {
      await PaymentEvent.create({
        id: newId(),
        paymentId: payment.id,
        eventType: 'verify',
        idempotencyKey: verifyKey,
        payload: { ok: result.ok, refId: result.refId ?? null },
      })
    } catch {
      // Concurrent verify — another request already recorded the event.
      await payment.refresh()
      return this.toDto(payment)
    }

    // 4. Gateway declined — no money moved.
    if (!result.ok) {
      return this.failPayment(payment, 'failed')
    }

    // 5. Gateway confirms capture — decide confirm vs needs_refund atomically.
    const capturedAt = DateTime.now()
    await db.transaction(async (trx) => {
      const locked = await Payment.query({ client: trx })
        .where('id', payment.id)
        .forUpdate()
        .firstOrFail()
      if (locked.status === 'paid' || locked.status === 'needs_refund') {
        return
      }

      const bookingRow = await Booking.query({ client: trx })
        .where('id', locked.bookingId)
        .forUpdate()
        .firstOrFail()
      const holdExpired = Boolean(
        bookingRow.holdExpiresAt && bookingRow.holdExpiresAt < DateTime.now()
      )
      const canConfirm = bookingRow.status === 'pending' && !holdExpired

      if (canConfirm) {
        locked.status = 'paid'
        locked.refId = result.refId ?? null
        locked.paidAt = capturedAt
        await locked.save()

        bookingRow.status = bookingConfig.statusAfterPaid
        bookingRow.paymentStatus = 'paid'
        bookingRow.holdExpiresAt = null
        await bookingRow.save()
        await ActivityService.recordSafe(
          {
            userId: locked.userId,
            eventType: 'payment.succeeded',
            entityType: 'payment',
            entityId: locked.id,
            metadata: { bookingId: locked.bookingId, amountToman: locked.amountToman },
          },
          trx
        )
        return
      }

      // Money captured but the booking is no longer confirmable — real cash
      // received, ops must refund manually. Never silently mark this `expired`.
      const reason =
        bookingRow.status === 'cancelled'
          ? 'booking_cancelled'
          : holdExpired
            ? 'hold_expired'
            : 'booking_not_pending'

      locked.status = 'needs_refund'
      locked.refId = result.refId ?? null
      locked.paidAt = capturedAt
      locked.metadata = {
        reason,
        bookingStatus: bookingRow.status,
        holdExpiredAt: bookingRow.holdExpiresAt ? bookingRow.holdExpiresAt.toISO() : null,
        refId: result.refId ?? null,
        capturedAt: capturedAt.toISO(),
      }
      await locked.save()

      // Release the stale hold if it's still sitting on the booking.
      if (bookingRow.status === 'pending' && holdExpired) {
        bookingRow.status = 'cancelled'
        bookingRow.paymentStatus = 'needs_refund'
        bookingRow.cancelledBy = 'system'
        bookingRow.cancellationReason = 'hold_expired'
        bookingRow.holdExpiresAt = null
        await bookingRow.save()
      } else if (bookingRow.paymentStatus !== 'needs_refund') {
        bookingRow.paymentStatus = 'needs_refund'
        await bookingRow.save()
      }

      await PaymentEvent.create(
        {
          id: newId(),
          paymentId: locked.id,
          eventType: 'captured_unconfirmable',
          idempotencyKey: `captured_unconfirmable:${locked.id}`,
          payload: { reason, bookingStatus: bookingRow.status, refId: result.refId ?? null },
        },
        { client: trx }
      )
      await ActivityService.recordSafe(
        {
          userId: locked.userId,
          eventType: 'payment.needs_refund',
          entityType: 'payment',
          entityId: locked.id,
          metadata: { bookingId: locked.bookingId, reason },
        },
        trx
      )
      console.error(
        '[ALERT:NEEDS_REFUND]',
        JSON.stringify({
          paymentId: locked.id,
          bookingId: locked.bookingId,
          userId: locked.userId,
          amountToman: locked.amountToman,
          refId: result.refId ?? null,
          reason,
        })
      )
    })

    await payment.refresh()
    return this.toDto(payment)
  }

  async getById(userId: string, id: string) {
    const payment = await Payment.find(id)
    if (!payment || payment.userId !== userId) return null
    return this.toDto(payment)
  }

  /**
   * User cancelled at the gateway (Status=NOK) while the booking hold is still active:
   * mark this payment attempt as `failed` without cancelling the booking so the user
   * can retry initiating a fresh payment before `holdExpiresAt`.
   */
  private async failPaymentKeepHold(payment: Payment) {
    await db.transaction(async (trx) => {
      payment.useTransaction(trx)
      payment.status = 'failed'
      await payment.save()
      await ActivityService.recordSafe(
        {
          userId: payment.userId,
          eventType: 'payment.failed',
          entityType: 'payment',
          entityId: payment.id,
          metadata: { bookingId: payment.bookingId, status: 'failed', holdPreserved: true },
        },
        trx
      )
    })
    await payment.refresh()
    return this.toDto(payment)
  }

  private async failPayment(payment: Payment, status: 'failed' | 'expired' | 'cancelled') {
    await db.transaction(async (trx) => {
      payment.useTransaction(trx)
      payment.status = status
      await payment.save()
      const booking = await Booking.findOrFail(payment.bookingId, { client: trx })
      if (booking.status === 'pending') {
        booking.status = 'cancelled'
        booking.paymentStatus = status === 'expired' ? 'expired' : 'failed'
        booking.cancelledBy = 'system'
        booking.cancellationReason = `payment_${status}`
        booking.holdExpiresAt = null
        await booking.save()
      }
      await ActivityService.recordSafe(
        {
          userId: payment.userId,
          eventType: 'payment.failed',
          entityType: 'payment',
          entityId: payment.id,
          metadata: { bookingId: payment.bookingId, status },
        },
        trx
      )
    })
    await payment.refresh()
    return this.toDto(payment)
  }

  private async paymentUrlFor(payment: Payment): Promise<string | undefined> {
    if (payment.status !== 'initiated' && payment.status !== 'redirecting') {
      return undefined
    }
    const callbackUrl =
      env.get('ZARINPAL_CALLBACK_URL') || 'http://127.0.0.1:3333/payments/zarinpal/callback'
    return getPaymentGateway().checkoutUrlFor({
      authority: payment.authority,
      amountRial: payment.amountRial,
      callbackUrl,
    })
  }

  private toDto(payment: Payment, paymentUrl?: string) {
    return {
      id: payment.id,
      bookingId: payment.bookingId,
      amount: payment.amountToman,
      status: payment.status,
      authority: payment.authority,
      refId: payment.refId,
      paidAt: payment.paidAt?.toISO() ?? null,
      expiresAt: payment.expiresAt.toISO()!,
      // Ops-facing hint only: money is real but couldn't be applied to the
      // booking, so someone needs to manually refund it.
      ...(payment.status === 'needs_refund' ? { opsAction: 'refund_required' as const } : {}),
      ...(paymentUrl ? { paymentUrl } : {}),
    }
  }
}
