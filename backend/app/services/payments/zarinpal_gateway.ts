import env from '#start/env'
import app from '@adonisjs/core/services/app'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { fetchJson, HttpNetworkError, HttpTimeoutError } from '#utils/http_client'
import fs from 'node:fs'
import path from 'node:path'

type FakeAuthorityState = {
  amountRial: number
  paid: boolean
  refunded: boolean
  refId?: string
  refundRef?: string
  forceVerifyFail?: boolean
}

export interface PaymentGateway {
  requestPayment(input: {
    amountRial: number
    description: string
    callbackUrl: string
    metadata?: Record<string, string>
  }): Promise<{ authority: string; paymentUrl: string }>
  checkoutUrlFor(input: { authority: string; amountRial: number; callbackUrl: string }): string
  verifyPayment(input: {
    authority: string
    amountRial: number
  }): Promise<{ ok: boolean; refId?: string }>
  /**
   * Request a refund at the gateway. `ok: true` only when the gateway
   * confirms the refund — callers must never mark a payment `refunded`
   * without this.
   */
  refundPayment(input: {
    authority: string
    amountRial: number
    refId?: string | null
  }): Promise<{ ok: boolean; refundRef?: string; raw?: Record<string, unknown> }>
}

/**
 * In-memory gateway used in tests and whenever no real Zarinpal merchant id
 * is configured. Mirrors `FakeSmsProvider` / `FakeObjectStorage`.
 */
export class FakeZarinpalGateway implements PaymentGateway {
  authorities = new Map<string, FakeAuthorityState>()
  /** When true, the next refundPayment call returns ok:false. */
  failNextRefund = false

  private persistPath(): string | null {
    if (app.inTest) return null
    try {
      return path.join(app.makePath('tmp'), 'fake-zarinpal-authorities.json')
    } catch {
      return null
    }
  }

  constructor() {
    this.loadFromDisk()
  }

  private loadFromDisk() {
    const file = this.persistPath()
    if (!file) return
    try {
      if (fs.existsSync(file)) {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, FakeAuthorityState>
        for (const [k, v] of Object.entries(raw)) {
          this.authorities.set(k, v)
        }
      }
    } catch {
      // Ignore corrupt dev cache
    }
  }

  private saveToDisk() {
    const file = this.persistPath()
    if (!file) return
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, JSON.stringify(Object.fromEntries(this.authorities.entries())), 'utf8')
    } catch {
      // Ignore write failures in read-only environments
    }
  }

  markVerifyFail(authority: string) {
    const row = this.authorities.get(authority)
    if (row) {
      row.forceVerifyFail = true
      this.saveToDisk()
    }
  }

  checkoutUrlFor(input: { authority: string; amountRial: number; callbackUrl: string }): string {
    try {
      const cb = new URL(input.callbackUrl)
      const checkout = new URL('/payments/zarinpal/fake-checkout', cb.origin)
      checkout.searchParams.set('Authority', input.authority)
      checkout.searchParams.set('amount', String(input.amountRial))
      return checkout.toString()
    } catch {
      return `/payments/zarinpal/fake-checkout?Authority=${encodeURIComponent(input.authority)}&amount=${encodeURIComponent(String(input.amountRial))}`
    }
  }

  async requestPayment(input: { amountRial: number; description: string; callbackUrl: string }) {
    const authority = `FAKE-${newId()}`
    this.authorities.set(authority, { amountRial: input.amountRial, paid: false, refunded: false })
    this.saveToDisk()
    return {
      authority,
      paymentUrl: this.checkoutUrlFor({
        authority,
        amountRial: input.amountRial,
        callbackUrl: input.callbackUrl,
      }),
    }
  }

  async verifyPayment(input: { authority: string; amountRial: number }) {
    const row = this.authorities.get(input.authority)
    if (!row || row.amountRial !== input.amountRial || row.forceVerifyFail) {
      return { ok: false }
    }
    row.paid = true
    row.refId = `REF-${newId().slice(0, 8)}`
    this.saveToDisk()
    return { ok: true, refId: row.refId }
  }

  async refundPayment(input: {
    authority: string
    amountRial: number
    refId?: string | null
  }): Promise<{ ok: boolean; refundRef?: string; raw?: Record<string, unknown> }> {
    if (this.failNextRefund) {
      this.failNextRefund = false
      return { ok: false, raw: { reason: 'forced_failure' } }
    }
    const row = this.authorities.get(input.authority)
    if (!row || !row.paid || row.amountRial !== input.amountRial) {
      return { ok: false, raw: { reason: 'not_paid_or_amount_mismatch' } }
    }
    if (row.refunded) {
      return { ok: true, refundRef: row.refundRef, raw: { already: true } }
    }
    row.refunded = true
    row.refundRef = `RFD-${newId().slice(0, 8)}`
    this.saveToDisk()
    return { ok: true, refundRef: row.refundRef, raw: { refId: input.refId ?? null } }
  }
}

const SANDBOX_REQUEST_URL = 'https://sandbox.zarinpal.com/pg/v4/payment/request.json'
const LIVE_REQUEST_URL = 'https://api.zarinpal.com/pg/v4/payment/request.json'
const SANDBOX_VERIFY_URL = 'https://sandbox.zarinpal.com/pg/v4/payment/verify.json'
const LIVE_VERIFY_URL = 'https://api.zarinpal.com/pg/v4/payment/verify.json'
const SANDBOX_REFUND_URL = 'https://sandbox.zarinpal.com/pg/v4/payment/refund.json'
const LIVE_REFUND_URL = 'https://api.zarinpal.com/pg/v4/payment/refund.json'
const SANDBOX_STARTPAY_BASE = 'https://sandbox.zarinpal.com/pg/StartPay/'
const LIVE_STARTPAY_BASE = 'https://www.zarinpal.com/pg/StartPay/'

/** Zarinpal success codes: 100 = fresh success, 101 = already verified. */
const SUCCESS_CODES = new Set([100, 101])

type ZarinpalResponseBody = {
  data?: {
    code?: number
    authority?: string
    ref_id?: number | string
    message?: string
  } | null
  errors?: { message?: string; code?: number } | unknown[] | null
}

/**
 * Real Zarinpal REST v4 driver. Amount is always Rials — callers must never
 * forward a client-supplied amount (see `PaymentService.initiate`, which
 * derives `amountRial` from the server-side booking price).
 */
export class ZarinpalGateway implements PaymentGateway {
  constructor(
    private readonly merchantId: string,
    private readonly sandbox: boolean
  ) {}

  private get requestUrl(): string {
    return this.sandbox ? SANDBOX_REQUEST_URL : LIVE_REQUEST_URL
  }

  private get verifyUrl(): string {
    return this.sandbox ? SANDBOX_VERIFY_URL : LIVE_VERIFY_URL
  }

  private get refundUrl(): string {
    return this.sandbox ? SANDBOX_REFUND_URL : LIVE_REFUND_URL
  }

  private get startPayBase(): string {
    return this.sandbox ? SANDBOX_STARTPAY_BASE : LIVE_STARTPAY_BASE
  }

  checkoutUrlFor(input: { authority: string; amountRial: number; callbackUrl: string }): string {
    return `${this.startPayBase}${input.authority}`
  }

  async requestPayment(input: {
    amountRial: number
    description: string
    callbackUrl: string
    metadata?: Record<string, string>
  }): Promise<{ authority: string; paymentUrl: string }> {
    const body = await this.post(this.requestUrl, {
      merchant_id: this.merchantId,
      amount: input.amountRial,
      callback_url: input.callbackUrl,
      description: input.description,
      metadata: input.metadata,
    })

    const code = body.data?.code
    const authority = body.data?.authority
    if (!code || !SUCCESS_CODES.has(code) || !authority) {
      throw AppException.server(
        this.errorMessage(body) ?? 'اتصال به درگاه پرداخت زرین‌پال ناموفق بود.'
      )
    }

    return { authority, paymentUrl: `${this.startPayBase}${authority}` }
  }

  async verifyPayment(input: {
    authority: string
    amountRial: number
  }): Promise<{ ok: boolean; refId?: string }> {
    const body = await this.post(this.verifyUrl, {
      merchant_id: this.merchantId,
      amount: input.amountRial,
      authority: input.authority,
    })

    const code = body.data?.code
    if (!code || !SUCCESS_CODES.has(code)) {
      return { ok: false }
    }
    return {
      ok: true,
      refId: body.data?.ref_id !== undefined ? String(body.data.ref_id) : undefined,
    }
  }

  async refundPayment(input: {
    authority: string
    amountRial: number
    refId?: string | null
  }): Promise<{ ok: boolean; refundRef?: string; raw?: Record<string, unknown> }> {
    const body = await this.post(this.refundUrl, {
      merchant_id: this.merchantId,
      authority: input.authority,
      amount: input.amountRial,
    })
    const code = body.data?.code
    const raw = body as unknown as Record<string, unknown>
    if (!code || !SUCCESS_CODES.has(code)) {
      return { ok: false, raw }
    }
    return {
      ok: true,
      refundRef: body.data?.ref_id !== undefined ? String(body.data.ref_id) : undefined,
      raw,
    }
  }

  private async post(url: string, payload: Record<string, unknown>): Promise<ZarinpalResponseBody> {
    try {
      const { body } = await fetchJson(url, {
        method: 'POST',
        body: payload,
        timeoutMs: 15_000,
        retries: 1,
      })
      if (!body || typeof body !== 'object') {
        throw AppException.server('پاسخ نامعتبر از درگاه پرداخت زرین‌پال دریافت شد.')
      }
      return body as ZarinpalResponseBody
    } catch (error) {
      if (error instanceof AppException) throw error
      if (error instanceof HttpTimeoutError || error instanceof HttpNetworkError) {
        throw AppException.server('اتصال به درگاه پرداخت زرین‌پال برقرار نشد. دوباره تلاش کنید.')
      }
      throw AppException.server('اتصال به درگاه پرداخت زرین‌پال برقرار نشد. دوباره تلاش کنید.')
    }
  }

  private errorMessage(body: ZarinpalResponseBody): string | null {
    if (!body.errors) return null
    if (Array.isArray(body.errors)) return null
    return body.errors.message ?? null
  }
}

let fakeGateway: FakeZarinpalGateway | null = null
let realGateway: ZarinpalGateway | null = null

/**
 * Driver select mirrors `sms_factory.ts` / `object_storage.ts`: fake in
 * tests or when `ZARINPAL_DRIVER=fake` or no merchant id is configured;
 * otherwise the real Zarinpal REST v4 client.
 */
export function getPaymentGateway(): PaymentGateway {
  const isProd = app.inProduction || env.get('NODE_ENV') === 'production'
  if (isProd) {
    if (env.get('ZARINPAL_DRIVER') === 'fake' || !env.get('ZARINPAL_MERCHANT_ID')) {
      throw AppException.server('پیکربندی درگاه پرداخت در محیط تولید معتبر نیست.')
    }
    realGateway ??= new ZarinpalGateway(
      env.get('ZARINPAL_MERCHANT_ID')!,
      env.get('ZARINPAL_SANDBOX') ?? false
    )
    return realGateway
  }

  if (app.inTest || env.get('ZARINPAL_DRIVER') === 'fake' || !env.get('ZARINPAL_MERCHANT_ID')) {
    fakeGateway ??= new FakeZarinpalGateway()
    return fakeGateway
  }
  realGateway ??= new ZarinpalGateway(
    env.get('ZARINPAL_MERCHANT_ID')!,
    env.get('ZARINPAL_SANDBOX') ?? true
  )
  return realGateway
}

/** Test-only: forces the next `getPaymentGateway()` call to re-derive drivers. */
export function resetPaymentGatewayForTests() {
  fakeGateway = null
  realGateway = null
}
