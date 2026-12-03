import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import Payment from '#models/payment'
import PaymentService from '#services/payments/payment_service'
import env from '#start/env'

export default class PaymentsController {
  async request({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const bookingId = request.input('bookingId')
    const idempotencyKey = request.input('idempotencyKey') || request.header('Idempotency-Key')
    const returnClient = request.input('returnClient')
    if (!bookingId || !idempotencyKey) {
      return response.status(422).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'شناسهٔ نوبت و کلید ایدمپوتنسی الزامی است.',
          field: 'bookingId',
        },
      })
    }
    return response.ok(
      await new PaymentService().initiate(user.id, bookingId, idempotencyKey, {
        returnClient: returnClient === 'native' ? 'native' : 'web',
      })
    )
  }

  /**
   * Zarinpal hits this URL with Authority + Status (inputs only).
   * Final outcome is always from server-side gateway verify.
   * Then redirect the user with an opaque `rid` only — never Status/Authority.
   *
   * Custom-scheme returns (`nobati://…`) are wrapped in a tiny HTML bridge so
   * Chrome Custom Tabs can hand off to the app (raw 302 to a non-http scheme
   * is often ignored by Custom Tabs).
   */
  async callback({ request, response }: HttpContext) {
    const authority = request.input('Authority')
    const status = request.input('Status')
    if (!authority) {
      return response.status(422).json({
        error: { code: 'VALIDATION_ERROR', message: 'Authority الزامی است.', field: 'Authority' },
      })
    }

    const paymentService = new PaymentService()
    const paymentDto = await paymentService.handleCallback(authority, status ?? 'NOK')
    const row = await Payment.find(paymentDto.id)
    const redirectTo = row ? paymentService.buildClientReturnUrl(row) : null
    if (redirectTo) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(redirectTo) && !/^https?:/i.test(redirectTo)) {
        return response
          .header('Content-Type', 'text/html; charset=utf-8')
          .send(paymentService.buildNativeReturnHtml(redirectTo))
      }
      return response.redirect(redirectTo)
    }

    return response.ok(paymentDto)
  }

  /**
   * Fake gateway checkout UI — only used when ZARINPAL_DRIVER=fake.
   * Lets the user confirm or cancel before hitting the real callback route.
   */
  async fakeCheckout({ request, response }: HttpContext) {
    if (
      env.get('NODE_ENV') === 'production' ||
      (env.get('ZARINPAL_DRIVER') !== 'fake' && !app.inTest)
    ) {
      return response.notFound({
        error: { code: 'NOT_FOUND', message: 'یافت نشد.', field: null },
      })
    }
    const authority = String(request.input('Authority') || '')
    const amount = String(request.input('amount') || '')
    if (!authority) {
      return response.status(422).send('Authority required')
    }
    const escapeHtml = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
    const ok = `/payments/zarinpal/callback?Authority=${encodeURIComponent(authority)}&Status=OK`
    const nok = `/payments/zarinpal/callback?Authority=${encodeURIComponent(authority)}&Status=NOK`
    const verifyFail = `/payments/zarinpal/callback?Authority=${encodeURIComponent(authority)}&Status=VERIFY_FAIL`
    const needsRefund = `/payments/zarinpal/callback?Authority=${encodeURIComponent(authority)}&Status=NEEDS_REFUND`
    const parsedAmount = Number(amount)
    const amountLabel =
      amount && Number.isFinite(parsedAmount) ? `${parsedAmount.toLocaleString('fa-IR')} ریال` : '—'
    const safeAuthority = escapeHtml(authority)
    return response.header('Content-Type', 'text/html; charset=utf-8').send(`<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>درگاه آزمایشی زرین‌پال</title>
  <style>
    body { font-family: sans-serif; max-width: 28rem; margin: 2rem auto; padding: 0 1rem; }
    a.btn { display: block; text-align: center; padding: 0.9rem 1rem; margin: 0.6rem 0;
            border-radius: 0.75rem; text-decoration: none; font-weight: 600; }
    .ok { background: #0d9488; color: #fff; }
    .nok { background: #f1f5f9; color: #0f172a; }
    .warn { background: #fef3c7; color: #92400e; }
    .err { background: #fee2e2; color: #991b1b; }
    .meta { color: #64748b; font-size: 0.9rem; word-break: break-all; }
  </style>
</head>
<body>
  <h1>درگاه آزمایشی</h1>
  <p>این صفحه فقط با <code>ZARINPAL_DRIVER=fake</code> فعال است. پرداخت واقعی انجام نمی‌شود.</p>
  <p class="meta">مبلغ: ${amountLabel}<br/>Authority: ${safeAuthority}</p>
  <a class="btn ok" href="${ok}">پرداخت موفق</a>
  <a class="btn nok" href="${nok}">انصراف از پرداخت</a>
  <a class="btn err" href="${verifyFail}">شبیه‌سازی خطای تایید (verify-fail)</a>
  <a class="btn warn" href="${needsRefund}">شبیه‌سازی پرداخت پس از انقضا (needs_refund)</a>
</body>
</html>`)
  }

  async verify({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new PaymentService().verify(params.id, user.id))
  }

  async show({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payment = await new PaymentService().getById(user.id, params.id)
    if (!payment) {
      return response.notFound({
        error: { code: 'NOT_FOUND', message: 'پرداخت پیدا نشد.', field: null },
      })
    }
    return response.ok(payment)
  }
}
