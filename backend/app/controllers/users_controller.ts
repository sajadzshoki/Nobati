import type { HttpContext } from '@adonisjs/core/http'
import ProfileService from '#services/users/profile_service'
import AppException from '#exceptions/app_exception'

export default class UsersController {
  /** POST /users/me/avatar — multipart field `avatar`; jpg/png/webp, ≤ 2MB. */
  async uploadAvatar({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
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
}
