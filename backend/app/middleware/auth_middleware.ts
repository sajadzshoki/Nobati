import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Authenticators } from '@adonisjs/auth/types'
import AppException from '#exceptions/app_exception'
import User from '#models/user'
import { AUTH_COOKIE_NAME, resolveAuthMode, resolveAuthorizationHeader } from '#utils/auth_cookie'

/**
 * Auth middleware authenticates HTTP requests and denies access to
 * unauthenticated, suspended, or soft-deleted users.
 */
export default class AuthMiddleware {
  redirectTo = '/login'

  async handle(
    ctx: HttpContext,
    next: NextFn,
    options: {
      guards?: (keyof Authenticators)[]
    } = {}
  ) {
    const mode = resolveAuthMode()
    const resolvedAuth = resolveAuthorizationHeader(
      mode,
      ctx.request.header('authorization'),
      ctx.request.cookie(AUTH_COOKIE_NAME)
    )
    if (resolvedAuth) {
      ctx.request.request.headers.authorization = resolvedAuth
    } else {
      delete ctx.request.request.headers.authorization
    }

    await ctx.auth.authenticateUsing(options.guards, { loginRoute: this.redirectTo })

    const user = ctx.auth.user as User | undefined
    if (user?.deletedAt) {
      throw AppException.unauthorized('حساب کاربری حذف شده است.')
    }
    if (user?.status === 'suspended') {
      throw AppException.forbidden('حساب کاربری شما مسدود شده است.')
    }

    return next()
  }
}
