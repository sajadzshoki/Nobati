/**
 * Production SMS via Kavenegar Verify Lookup (or simple send).
 * Never log the OTP code. Timeout + one network retry via fetchJson.
 *
 * API: GET https://api.kavenegar.com/v1/{apiKey}/verify/lookup.json
 *   ?receptor=…&token=…&template=…
 * Fallback when no template: GET …/sms/send.json?receptor=…&sender=…&message=…
 */

import AppException from '#exceptions/app_exception'
import { fetchJson, HttpNetworkError, HttpTimeoutError } from '#utils/http_client'

export interface SmsProvider {
  sendOtp(phone: string, code: string): Promise<void>
}

export class KavenegarSmsProvider implements SmsProvider {
  constructor(
    private readonly apiKey: string,
    private readonly sender: string,
    private readonly template?: string | null
  ) {}

  async sendOtp(phone: string, code: string): Promise<void> {
    if (!this.apiKey) {
      throw AppException.server('سرویس پیامک پیکربندی نشده است.')
    }

    try {
      if (this.template) {
        await this.lookup(phone, code)
      } else {
        await this.sendPlain(phone, code)
      }
    } catch (error) {
      if (error instanceof AppException) throw error
      if (error instanceof HttpTimeoutError || error instanceof HttpNetworkError) {
        throw AppException.server('ارسال پیامک ناموفق بود. کمی بعد دوباره تلاش کنید.')
      }
      throw AppException.server('ارسال پیامک ناموفق بود. کمی بعد دوباره تلاش کنید.')
    }
  }

  private async lookup(phone: string, code: string) {
    const url =
      `https://api.kavenegar.com/v1/${encodeURIComponent(this.apiKey)}/verify/lookup.json` +
      `?receptor=${encodeURIComponent(phone)}` +
      `&token=${encodeURIComponent(code)}` +
      `&template=${encodeURIComponent(this.template!)}`
    const { status, body } = await fetchJson(url, { method: 'GET', timeoutMs: 10_000, retries: 1 })
    this.assertOk(status, body)
  }

  private async sendPlain(phone: string, code: string) {
    // Message body is intentional — template preferred in production.
    const message = `کد ورود وقتینو: ${code}`
    const url =
      `https://api.kavenegar.com/v1/${encodeURIComponent(this.apiKey)}/sms/send.json` +
      `?receptor=${encodeURIComponent(phone)}` +
      `&sender=${encodeURIComponent(this.sender || '')}` +
      `&message=${encodeURIComponent(message)}`
    const { status, body } = await fetchJson(url, { method: 'GET', timeoutMs: 10_000, retries: 1 })
    this.assertOk(status, body)
  }

  private assertOk(status: number, body: unknown) {
    const returnStatus =
      body && typeof body === 'object' && 'return' in body
        ? (body as { return?: { status?: number; message?: string } }).return?.status
        : undefined
    // Kavenegar: return.status 200 = success
    if (status >= 200 && status < 300 && returnStatus === 200) return
    throw AppException.server('سرویس پیامک درخواست را نپذیرفت.')
  }
}

/**
 * Test/dev SMS sink. Codes are kept in-memory for assertions only —
 * never returned from HTTP responses in production paths.
 */
export class FakeSmsProvider implements SmsProvider {
  readonly sent: Array<{ phone: string; code: string }> = []

  async sendOtp(phone: string, code: string): Promise<void> {
    this.sent.push({ phone, code })
  }

  lastCodeFor(phone: string): string | undefined {
    return [...this.sent].reverse().find((s) => s.phone === phone)?.code
  }

  clear() {
    this.sent.length = 0
  }
}
