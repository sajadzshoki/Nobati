import type { HttpContext } from '@adonisjs/core/http'
import AuthService from '#services/auth/auth_service'
import ProfileService from '#services/users/profile_service'
import { AUTH_COOKIE_NAME, getAuthCookieOptions, resolveAuthMode } from '#utils/auth_cookie'
import vine from '@vinejs/vine'

const requestOtpValidator = vine.compile(
  vine.object({
    phone: vine.string().trim().minLength(8).maxLength(20),
  })
)

const verifyOtpValidator = vine.compile(
  vine.object({
    phone: vine.string().trim().minLength(8).maxLength(20),
    code: vine.string().trim().minLength(4).maxLength(8),
    requestId: vine.string().trim().minLength(10).maxLength(64),
  })
)

const updateProfileValidator = vine.compile(
  vine.object({
    firstName: vine.string().trim().optional(),
    lastName: vine.string().trim().optional(),
    avatarUrl: vine.string().trim().optional().nullable(),
  })
)

export default class AuthController {
  async requestOtp({ request, response }: HttpContext) {
    const { phone } = await request.validateUsing(requestOtpValidator)
    const auth = new AuthService()
    const result = await auth.requestOtp(phone, request.ip())
    return response.ok(result)
  }

  async verifyOtp({ request, response }: HttpContext) {
    const payload = await request.validateUsing(verifyOtpValidator)
    const auth = new AuthService()
    const session = await auth.verifyOtp(
      payload.phone,
      payload.code,
      payload.requestId,
      request.ip()
    )
    const authMode = resolveAuthMode()
    const clientPlatform = request.header('x-client-platform')?.trim().toLowerCase()

    const shouldSetCookie =
      authMode === 'cookie' || (authMode === 'dual' && clientPlatform !== 'native')
    if (shouldSetCookie) {
      response.cookie(AUTH_COOKIE_NAME, session.accessToken, getAuthCookieOptions(request))
    }

    const shouldRedactBodyToken =
      authMode === 'cookie' || (authMode === 'dual' && clientPlatform === 'web')
    return response.ok(shouldRedactBodyToken ? { ...session, accessToken: '' } : session)
  }

  async me({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const authService = new AuthService()
    return response.ok({
      user: await authService.serializeUser(user),
      accessToken: '',
      issuedAt: user.createdAt.toISO(),
      expiresAt: null,
    })
  }

  /** PATCH /auth/me — `firstName`/`lastName` omitted = unchanged; `avatarUrl: null` clears it. */
  async updateProfile({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(updateProfileValidator)
    const { avatarPersisted } = await new ProfileService().updateProfile(user, payload)
    const authService = new AuthService()
    return response.ok({
      user: await authService.serializeUser(user),
      avatarPersisted,
    })
  }

  async logout({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const token = auth.user?.currentAccessToken
    const authService = new AuthService()
    await authService.logout(user, token?.identifier as string | number | undefined, request.ip())
    if (resolveAuthMode() !== 'bearer') {
      response.clearCookie(AUTH_COOKIE_NAME, getAuthCookieOptions(request))
    }
    return response.noContent()
  }
}
