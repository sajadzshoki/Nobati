import { isNativePlatform } from '~/utils/capacitor'
import type { AppUser, AuthSession } from '~/types/user'
import { ServiceError } from '~/utils/errors'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { ApiTokenStore } from '~/services/api/token-store'
import type { AuthService, OtpRequestResult, VerifyOtpInput } from './auth-service'

/** پاسخ `GET /auth/me` — بک‌اند `accessToken` را همیشه خالی می‌دهد (توکن از هدر می‌آید، نه از بدنه). */
interface MeResponse {
  user: AppUser
  accessToken: string
  issuedAt: string
  expiresAt: string | null
}

const FAR_FUTURE_SESSION_DAYS = 30

/**
 * پیاده‌سازی واقعی سرویس احراز هویت — روی AdonisJS.
 *
 *   POST /auth/request-otp · POST /auth/verify-otp · GET /auth/me · POST /auth/logout
 *
 * توکن از پاسخ `verify-otp` یک‌بار می‌آید و در `ApiTokenStore` نگه داشته
 * می‌شود؛ `GET /auth/me` فقط برای تازه‌کردن اسنپ‌شات کاربر و اعتبارسنجی توکن
 * صدا زده می‌شود (بدنه‌اش `accessToken`/`expiresAt` واقعی ندارد).
 */
export class ApiAuthService implements AuthService {
  constructor(
    private readonly http: ApiHttpClient,
    private readonly tokenStore: ApiTokenStore
  ) {}

  async requestOtp(phone: string): Promise<OtpRequestResult> {
    return this.http.request<OtpRequestResult>('/auth/request-otp', {
      method: 'POST',
      body: { phone }
    })
  }

  async verifyOtp(input: VerifyOtpInput): Promise<AuthSession> {
    const rawSession = await this.http.request<AuthSession>('/auth/verify-otp', {
      method: 'POST',
      body: input
    })
    const session: AuthSession = isNativePlatform()
      ? rawSession
      : { ...rawSession, accessToken: '' }

    await this.tokenStore.setToken(isNativePlatform() ? session.accessToken : null)
    await this.tokenStore.setSession(session)
    return session
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    const native = isNativePlatform()
    const token = native ? await this.tokenStore.getToken() : null
    const stored = await this.tokenStore.getSession()

    if (native && !token) return null
    if (!native && !stored) return null

    try {
      const response = await this.http.request<MeResponse>('/auth/me')
      const session: AuthSession = {
        user: response.user,
        accessToken: token ?? '',
        issuedAt: stored?.issuedAt ?? response.issuedAt,
        expiresAt: stored?.expiresAt
          ?? response.expiresAt
          ?? new Date(Date.now() + FAR_FUTURE_SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString()
      }
      await this.tokenStore.setSession(session)
      return session
    }
    catch (error) {
      if (error instanceof ServiceError && error.code === 'UNAUTHORIZED') {
        await this.clearLocalSession()
        return null
      }
      throw error
    }
  }

  async logout(): Promise<void> {
    try {
      await this.http.request<undefined>('/auth/logout', { method: 'POST' })
    }
    finally {
      await this.clearLocalSession()
    }
  }

  async clearLocalSession(): Promise<void> {
    await this.tokenStore.clear()
  }

  async replaceSessionUser(user: AppUser): Promise<void> {
    const session = await this.tokenStore.getSession()
    if (!session) return
    await this.tokenStore.setSession({ ...session, user })
  }
}
