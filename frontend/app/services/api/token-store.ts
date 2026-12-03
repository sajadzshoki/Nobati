import type { AuthSession } from '~/types/user'
import { isNativePlatform } from '~/utils/capacitor'

/**
 * ذخیرهٔ توکن/نشست حالت `api`.
 *
 * وب (`AUTH_MODE=dual`):
 *   توکن واقعی فقط در کوکی `HttpOnly` بک‌اند نگه داشته می‌شود و هرگز در
 *   `document.cookie` یا Web Storage ذخیره نمی‌شود. کوکی غیرحساس
 *   `wq_api_session` فقط snapshot پروفایل کاربر (با `accessToken: ''`) را
 *   برای هیدراتاسیون اولیهٔ UI نگه می‌دارد.
 *
 * Capacitor (native):
 *   Keystore/Keychain از طریق `capacitor-secure-storage-plugin`.
 */

const ACCESS_TOKEN_KEY = 'wq_access_token'
const SESSION_KEY = 'wq_api_session'
const MAX_AGE_SECONDS = 30 * 24 * 60 * 60

interface SecureStorageLike {
  get: (options: { key: string }) => Promise<{ value: string }>
  set: (options: { key: string; value: string }) => Promise<void>
  remove: (options: { key: string }) => Promise<{ value: boolean }>
}

export class ApiTokenStore {
  private readonly isHttpsClient =
    import.meta.client && typeof window !== 'undefined' && window.location.protocol === 'https:'

  /** پاک‌سازی کوکی قدیمی توکن در وب — هرگز مقدار جدیدی روی آن نوشته نمی‌شود. */
  private readonly legacyTokenCookie = useCookie<string | null>(ACCESS_TOKEN_KEY, {
    default: () => null,
    sameSite: 'lax',
    secure: this.isHttpsClient,
    maxAge: MAX_AGE_SECONDS,
  })

  private readonly sessionCookie = useCookie<AuthSession | null>(SESSION_KEY, {
    default: () => null,
    sameSite: 'lax',
    secure: this.isHttpsClient,
    maxAge: MAX_AGE_SECONDS,
  })

  private async secureStorage(): Promise<SecureStorageLike | null> {
    if (!import.meta.client || !isNativePlatform()) return null
    try {
      const mod = await import('capacitor-secure-storage-plugin')
      const plugin = mod.SecureStoragePlugin
      if (!plugin) return null
      // Capacitor plugins are thenables; returning them from `async` makes JS
      // await `.then()` and throws "X.then() is not implemented on android".
      return {
        get: options => plugin.get(options),
        set: options => plugin.set(options),
        remove: options => plugin.remove(options),
      }
    }
    catch {
      return null
    }
  }

  private async readSecure(key: string): Promise<string | null> {
    const secure = await this.secureStorage()
    if (!secure) return null
    try {
      const { value } = await secure.get({ key })
      return value || null
    }
    catch {
      return null
    }
  }

  private async writeSecure(key: string, value: string | null): Promise<void> {
    const secure = await this.secureStorage()
    if (!secure) return
    try {
      if (value) await secure.set({ key, value })
      else await secure.remove({ key })
    }
    catch {
      // نادیده — fallback وب/کوکی
    }
  }

  async getToken(): Promise<string | null> {
    if (isNativePlatform()) {
      return await this.readSecure(ACCESS_TOKEN_KEY)
    }
    // وب از کوکی HttpOnly بک‌اند استفاده می‌کند؛ توکن خام در JS نگهداری نمی‌شود.
    return null
  }

  async setToken(token: string | null): Promise<void> {
    if (isNativePlatform()) {
      await this.writeSecure(ACCESS_TOKEN_KEY, token)
      return
    }
    if (this.legacyTokenCookie.value !== null) {
      this.legacyTokenCookie.value = null
    }
  }

  async getSession(): Promise<AuthSession | null> {
    if (isNativePlatform()) {
      const raw = await this.readSecure(SESSION_KEY)
      if (raw) {
        try {
          return JSON.parse(raw) as AuthSession
        }
        catch {
          return null
        }
      }
      return null
    }
    return this.sessionCookie.value
  }

  async setSession(session: AuthSession | null): Promise<void> {
    if (isNativePlatform()) {
      await this.writeSecure(SESSION_KEY, session ? JSON.stringify(session) : null)
      return
    }
    if (this.legacyTokenCookie.value !== null) {
      this.legacyTokenCookie.value = null
    }
    this.sessionCookie.value = session ? { ...session, accessToken: '' } : null
  }

  async clear(): Promise<void> {
    await this.setToken(null)
    await this.setSession(null)
  }
}
