import type { AuthService } from '~/services/auth/auth-service'
import type { AvatarService } from '~/services/avatars/avatar-service'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { AppUser } from '~/types/user'
import type { ProfileUpdateResult, UpdateProfileInput, UserService } from './user-service'

interface MeResponse {
  user: AppUser
}

interface UpdateProfileResponse {
  user: AppUser
  avatarPersisted: boolean
}

/**
 * پیاده‌سازی واقعی مخزن پروفایل — روی AdonisJS.
 *
 *   getProfile     → GET   /auth/me     (فقط بخش `user`)
 *   updateProfile  → PATCH /auth/me     (`firstName?`/`lastName?`)
 *
 * آواتار *قبل* از `PATCH /auth/me` و از طریق `AvatarService.persist` مدیریت
 * می‌شود (آپلود/حذف واقعی)؛ خودِ `avatarUrl` هرگز در بدنهٔ این PATCH فرستاده
 * نمی‌شود — بک‌اند مقدار `data:` را رد می‌کند و مقدار نهایی از همان
 * آپلود/حذف روی ردیف کاربر نشسته است، پس `GET`/`PATCH` بعدی همان را می‌بینند.
 */
export class ApiUserService implements UserService {
  constructor(
    private readonly http: ApiHttpClient,
    private readonly auth: AuthService,
    private readonly avatars: AvatarService
  ) {}

  async getProfile(): Promise<AppUser> {
    const response = await this.http.request<MeResponse>('/auth/me')
    return response.user
  }

  async updateProfile(input: UpdateProfileInput): Promise<ProfileUpdateResult> {
    let avatarPersisted = true

    if (input.avatarUrl !== undefined) {
      const result = await this.avatars.persist('', input.avatarUrl)
      avatarPersisted = result.persisted
    }

    const body: Record<string, unknown> = {}
    if (input.firstName !== undefined) body.firstName = input.firstName
    if (input.lastName !== undefined) body.lastName = input.lastName

    const response = await this.http.request<UpdateProfileResponse>('/auth/me', {
      method: 'PATCH',
      body
    })

    await this.auth.replaceSessionUser(response.user)
    return { user: response.user, avatarPersisted }
  }

  async deleteAccount(): Promise<{ deleted: true }> {
    const result = await this.http.request<{ deleted: true }>('/users/me', { method: 'DELETE' })
    await this.auth.clearLocalSession()
    return result
  }
}
