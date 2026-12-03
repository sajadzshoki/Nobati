import { DateTime } from 'luxon'
import { newId } from '#utils/id'
import authPolicy from '#config/auth_policy'
import AppException from '#exceptions/app_exception'
import { normalizeIranianMobile } from '#utils/phone'
import { generateNumericOtp, hashOtpCode, safeEqualHex } from '#utils/otp'
import { getSmsProvider } from '#services/sms/sms_factory'
import env from '#start/env'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import OtpChallenge from '#models/otp_challenge'

export type Capability =
  | { kind: 'customer' }
  | { kind: 'owner'; businessId: string }
  | { kind: 'employee'; businessId: string; employeeId: string }

export default class AuthService {
  private pepper() {
    return env.get('APP_KEY')
  }

  async requestOtp(rawPhone: string, ip: string | null) {
    const phone = normalizeIranianMobile(rawPhone)
    if (!phone) {
      throw AppException.validation('شماره موبایل معتبر وارد کنید.', 'phone')
    }

    await this.assertRateLimits(phone, ip)

    // Deterministic OTP is locked to development/test + SMS_DRIVER=fake.
    // Production (or real Kavenegar) never honors FAKE_OTP_CODE even if set.
    const fakeCode = this.resolveFakeOtpCode()
    const code = fakeCode ?? generateNumericOtp(authPolicy.otpLength)
    const requestId = newId()
    const now = DateTime.now()
    const challenge = await OtpChallenge.create({
      id: newId(),
      requestId,
      phone,
      codeHash: hashOtpCode(code, this.pepper()),
      expiresAt: now.plus({ seconds: authPolicy.otpTtlSeconds }),
      consumedAt: null,
      attempts: 0,
      maxAttempts: authPolicy.maxAttempts,
      ip,
    })

    await getSmsProvider().sendOtp(phone, code)

    return {
      requestId: challenge.requestId,
      expiresIn: authPolicy.otpTtlSeconds,
    }
  }

  async verifyOtp(rawPhone: string, code: string, requestId: string) {
    const phone = normalizeIranianMobile(rawPhone)
    if (!phone) {
      throw AppException.validation('شماره موبایل معتبر وارد کنید.', 'phone')
    }
    if (!code || !requestId) {
      throw AppException.validation('کد تأیید را وارد کنید.', 'code')
    }

    const verifyResult = await db.transaction(async (trx) => {
      const challenge = await OtpChallenge.query({ client: trx })
        .where('request_id', requestId)
        .forUpdate()
        .first()
      if (!challenge || challenge.phone !== phone) {
        return { ok: false as const, message: 'کد تأیید نامعتبر است.' }
      }
      if (challenge.consumedAt) {
        return { ok: false as const, message: 'این کد قبلاً استفاده شده است.' }
      }
      if (challenge.expiresAt < DateTime.now()) {
        return { ok: false as const, message: 'کد تأیید منقضی شده است.' }
      }
      if (challenge.attempts >= challenge.maxAttempts) {
        return { ok: false as const, message: 'تعداد تلاش‌ها بیش از حد مجاز است.' }
      }

      const expected = hashOtpCode(code.trim(), this.pepper())
      if (!safeEqualHex(expected, challenge.codeHash)) {
        challenge.attempts += 1
        await challenge.save()
        return { ok: false as const, message: 'کد تأیید نادرست است.' }
      }

      challenge.consumedAt = DateTime.now()
      await challenge.save()

      const user = await User.firstOrCreate(
        { phone },
        {
          id: newId(),
          phone,
          firstName: null,
          lastName: null,
          avatarUrl: null,
        },
        { client: trx }
      )

      return { ok: true as const, user }
    })

    if (!verifyResult.ok) {
      throw AppException.validation(verifyResult.message, 'code')
    }
    const user = verifyResult.user

    const token = await User.accessTokens.create(user, ['*'], {
      expiresIn: authPolicy.accessTokenExpiresIn,
    })

    return {
      user: await this.serializeUser(user),
      accessToken: token.value!.release(),
      issuedAt: DateTime.now().toISO()!,
      expiresAt: token.expiresAt
        ? DateTime.fromJSDate(token.expiresAt as unknown as Date).toISO()!
        : DateTime.now().plus({ days: 30 }).toISO()!,
    }
  }

  async logout(user: User, tokenIdentifier: string | number | undefined) {
    if (tokenIdentifier !== undefined && tokenIdentifier !== null) {
      await User.accessTokens.delete(user, tokenIdentifier)
    }
  }

  async serializeUser(user: User) {
    const capabilities = await this.capabilitiesFor(user.id)
    return {
      id: user.id,
      phone: user.phone,
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
      avatarUrl: user.avatarUrl,
      capabilities,
      createdAt: user.createdAt.toISO()!,
    }
  }

  async capabilitiesFor(userId: string): Promise<Capability[]> {
    const caps: Capability[] = [{ kind: 'customer' }]

    const owned = await db
      .from('businesses')
      .where('owner_user_id', userId)
      .whereNull('deleted_at')
      .select('id')
    for (const row of owned) {
      caps.push({ kind: 'owner', businessId: row.id })
    }

    const employed = await db
      .from('employees')
      .where('user_id', userId)
      .whereNull('deleted_at')
      .select('id', 'business_id')
    for (const row of employed) {
      caps.push({ kind: 'employee', businessId: row.business_id, employeeId: row.id })
    }

    return caps
  }

  /**
   * Fake OTP + rate-limit bypass are allowed only when:
   *   NODE_ENV ∈ {development, test} AND SMS_DRIVER=fake AND FAKE_OTP_CODE set.
   * Production can never activate this path accidentally.
   */
  private allowDevFakeOtp(): boolean {
    const nodeEnv = env.get('NODE_ENV')
    return (nodeEnv === 'development' || nodeEnv === 'test') && env.get('SMS_DRIVER') === 'fake'
  }

  private resolveFakeOtpCode(): string | null {
    if (!this.allowDevFakeOtp()) return null
    const code = env.get('FAKE_OTP_CODE')
    if (!code) return null
    if (!/^\d{4,8}$/.test(code)) {
      throw AppException.server('FAKE_OTP_CODE must be 4–8 digits when SMS_DRIVER=fake.')
    }
    return code
  }

  private async assertRateLimits(phone: string, ip: string | null) {
    if (this.allowDevFakeOtp() && env.get('FAKE_OTP_CODE')) {
      return
    }

    const since = DateTime.now().minus({ minutes: authPolicy.requestWindowMinutes }).toSQL()!
    const phoneCount = await OtpChallenge.query()
      .where('phone', phone)
      .where('created_at', '>=', since)
      .count('* as total')
    const phoneTotal = Number(phoneCount[0].$extras.total ?? phoneCount[0].$extras.count ?? 0)
    if (phoneTotal >= authPolicy.requestLimitPerPhone) {
      throw AppException.rateLimited('تعداد درخواست کد بیش از حد مجاز است.')
    }

    if (ip) {
      const ipCount = await OtpChallenge.query()
        .where('ip', ip)
        .where('created_at', '>=', since)
        .count('* as total')
      const ipTotal = Number(ipCount[0].$extras.total ?? ipCount[0].$extras.count ?? 0)
      if (ipTotal >= authPolicy.requestLimitPerIp) {
        throw AppException.rateLimited('تعداد درخواست از این شبکه بیش از حد مجاز است.')
      }
    }
  }
}
