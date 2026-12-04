import type { HttpContext } from '@adonisjs/core/http'
import ProfileService from '#services/users/profile_service'
import AppException from '#exceptions/app_exception'
import { avatarUploadLimiter } from '#utils/rate_limiter'
import { AUTH_COOKIE_NAME, getAuthCookieOptions, resolveAuthMode } from '#utils/auth_cookie'

export default class UsersController {
  /** POST /users/me/avatar — multipart field `avatar`; jpg/png/webp, ≤ 2MB. */
  async uploadAvatar({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    avatarUploadLimiter.hit(
      `avatar:${user.id}`,
      10,
      10 * 60_000,
      'تعداد آپلود آواتار بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.'
    )
    const file = request.file('avatar', {
      size: '2mb',
      extnames: ['jpg', 'jpeg', 'png', 'webp'],
    })
    if (!file) {
      throw AppException.validation('تصویر آواتار الزامی است.', 'avatar')
    }
    const result = await new ProfileService().uploadAvatar(user, file)
    return response.ok(result)
  }

  /** DELETE /users/me/avatar — clears the avatar and frees the underlying object. */
  async deleteAvatar({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const result = await new ProfileService().deleteAvatar(user)
    return response.ok(result)
  }

  /** DELETE /users/me — anonymizes account, revokes tokens, clears auth cookie. */
  async destroyMe({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const result = await new ProfileService().deleteAccount(user)
    if (resolveAuthMode() !== 'bearer') {
      response.clearCookie(AUTH_COOKIE_NAME, getAuthCookieOptions())
    }
    return response.ok(result)
  }
}
