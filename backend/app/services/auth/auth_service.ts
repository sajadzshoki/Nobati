import { DateTime } from 'luxon'
import { newId } from '#utils/id'
import authPolicy from '#config/auth_policy'
import AppException from '#exceptions/app_exception'
import { normalizeIranianMobile } from '#utils/phone'
import { generateNumericOtp, hashOtpCode, safeEqualHex } from '#utils/otp'
import { getSmsProvider } from '#services/sms/sms_factory'
import { verifyOtpLimiter } from '#utils/rate_limiter'
import env from '#start/env'
import db from '@adonisjs/lucid/services/db'
import User, { type UserCapability } from '#models/user'
import OtpChallenge from '#models/otp_challenge'
import { isSystemAdminUser, resolveAdminRole } from '#services/admin/system_admin'
import ActivityService from '#services/analytics/activity_service'

export type Capability = UserCapability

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

    try {
      await getSmsProvider().sendOtp(phone, code)
      if (
        env.get('NODE_ENV') === 'development' &&
        env.get('SMS_DRIVER') === 'fake' &&
        !env.get('FAKE_OTP_CODE')
      ) {
        console.info(`[DEV OTP] phone=${phone} code=${code}`)
      }
    } catch (error) {
      // Do not consume user's OTP request quota when SMS delivery fails.
      await challenge.delete().catch(() => {})
      throw error
    }

    await ActivityService.recordSafe({
      eventType: 'auth.otp_requested',
      entityType: 'otp_challenge',
      entityId: challenge.requestId,
      metadata: { phoneLast4: phone.slice(-4) },
      ipAddress: ip,
    })

    return {
      requestId: challenge.requestId,
      expiresIn: authPolicy.otpTtlSeconds,
    }
  }

  async verifyOtp(rawPhone: string, code: string, requestId: string, ip: string | null = null) {
    const phone = normalizeIranianMobile(rawPhone)
    if (!phone) {
      throw AppException.validation('شماره موبایل معتبر وارد کنید.', 'phone')
    }
    if (!code || !requestId) {
      throw AppException.validation('کد تأیید را وارد کنید.', 'code')
    }

    if (!(this.allowDevFakeOtp() && env.get('FAKE_OTP_CODE'))) {
      const windowMs = authPolicy.requestWindowMinutes * 60_000
      verifyOtpLimiter.hit(
        `verify:phone:${phone}`,
        15,
        windowMs,
        'تعداد تلاش‌های بررسی کد بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.'
      )
      if (ip) {
        verifyOtpLimiter.hit(
          `verify:ip:${ip}`,
          30,
          windowMs,
          'تعداد تلاش‌ها از این شبکه بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.'
        )
      }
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

      const existing = await User.query({ client: trx }).where('phone', phone).first()
      let isNewUser = false
      let user: User
      if (existing) {
        if (existing.deletedAt) {
          return {
            ok: false as const,
            blocked: 'deleted' as const,
            message: 'حساب کاربری حذف شده است.',
          }
        }
        if (existing.status === 'suspended') {
          return {
            ok: false as const,
            blocked: 'suspended' as const,
            message: 'حساب کاربری شما مسدود شده است.',
          }
        }
        existing.lastLoginAt = DateTime.now()
        await existing.save()
        user = existing
      } else {
        isNewUser = true
        user = await User.create(
          {
            id: newId(),
            phone,
            firstName: null,
            lastName: null,
            avatarUrl: null,
            status: 'active',
            lastLoginAt: DateTime.now(),
            marketingOptIn: false,
          },
          { client: trx }
        )
      }

      return { ok: true as const, user, isNewUser }
    })

    if (!verifyResult.ok) {
      await ActivityService.recordSafe({
        eventType: 'auth.login_failed',
        metadata: {
          reason: verifyResult.blocked ?? 'invalid_otp',
          phoneLast4: phone.slice(-4),
        },
        ipAddress: ip,
      })
      if (verifyResult.blocked === 'suspended') {
        throw AppException.forbidden(verifyResult.message)
      }
      if (verifyResult.blocked === 'deleted') {
        throw AppException.unauthorized(verifyResult.message)
      }
      throw AppException.validation(verifyResult.message, 'code')
    }
    const { user, isNewUser } = verifyResult

    if (isNewUser) {
      await ActivityService.recordSafe({
        userId: user.id,
        eventType: 'user.registered',
        entityType: 'user',
        entityId: user.id,
        metadata: { registrationSeq: user.registrationSeq ?? null },
        ipAddress: ip,
      })
    }

    await ActivityService.recordSafe({
      userId: user.id,
      eventType: 'auth.login_succeeded',
      entityType: 'user',
      entityId: user.id,
      metadata: { isNewUser },
      ipAddress: ip,
    })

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

  async logout(user: User, tokenIdentifier: string | number | undefined, ip: string | null = null) {
    if (tokenIdentifier !== undefined && tokenIdentifier !== null) {
      await User.accessTokens.delete(user, tokenIdentifier)
    }
    await ActivityService.recordSafe({
      userId: user.id,
      eventType: 'auth.logout',
      entityType: 'user',
      entityId: user.id,
      ipAddress: ip,
    })
  }

  async serializeUser(user: User) {
    const capabilities = await this.capabilitiesFor(user.id, user)
    return {
      id: user.id,
      phone: user.phone,
      email: user.email ?? null,
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
      avatarUrl: user.avatarUrl,
      status: user.status ?? 'active',
      marketingOptIn: Boolean(user.marketingOptIn),
      registrationSeq: user.registrationSeq ?? null,
      capabilities,
      isSystemAdmin: isSystemAdminUser(user),
      createdAt: user.createdAt.toISO()!,
    }
  }

  async capabilitiesFor(userId: string, loadedUser?: User): Promise<Capability[]> {
    const caps: Capability[] = [{ kind: 'customer' }]
    const ownerBusinessIds = new Set<string>()
    const employeePairs = new Map<string, { businessId: string; employeeId: string }>()

    const owned = await db
      .from('businesses')
      .where('owner_user_id', userId)
      .whereNull('deleted_at')
      .select('id')
    for (const row of owned) {
      ownerBusinessIds.add(row.id)
    }

    const employed = await db
      .from('employees')
      .join('businesses', 'businesses.id', 'employees.business_id')
      .where('employees.user_id', userId)
      .whereNull('employees.deleted_at')
      .whereNull('businesses.deleted_at')
      .select('employees.id as employeeId', 'employees.business_id as businessId')
    for (const row of employed) {
      employeePairs.set(row.employeeId, {
        businessId: row.businessId,
        employeeId: row.employeeId,
      })
    }

    const members = await db
      .from('business_members')
      .join('businesses', 'businesses.id', 'business_members.business_id')
      .where('business_members.user_id', userId)
      .whereNull('businesses.deleted_at')
      .select(
        'business_members.role',
        'business_members.business_id as businessId',
        'business_members.employee_id as employeeId'
      )
    for (const row of members) {
      if (row.role === 'owner') {
        ownerBusinessIds.add(row.businessId)
      } else if (row.role === 'employee' && row.employeeId && !employeePairs.has(row.employeeId)) {
        const activeEmployee = await db
          .from('employees')
          .where('id', row.employeeId)
          .whereNull('deleted_at')
          .first()
        if (activeEmployee) {
          employeePairs.set(row.employeeId, {
            businessId: row.businessId,
            employeeId: row.employeeId,
          })
        }
      }
    }

    for (const businessId of ownerBusinessIds) {
      caps.push({ kind: 'owner', businessId })
    }
    for (const pair of employeePairs.values()) {
      caps.push({ kind: 'employee', businessId: pair.businessId, employeeId: pair.employeeId })
    }

    const userRecord = loadedUser ?? (await User.find(userId))
    if (userRecord) {
      const adminRole = resolveAdminRole(userRecord)
      if (adminRole) {
        caps.push({ kind: 'admin', role: adminRole })
      }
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
