import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Authenticators } from '@adonisjs/auth/types'
import { AUTH_COOKIE_NAME, resolveAuthMode, resolveAuthorizationHeader } from '#utils/auth_cookie'

/**
 * Auth middleware is used authenticate HTTP requests and deny
 * access to unauthenticated users.
 */
export default class AuthMiddleware {
  /**
   * The URL to redirect to, when authentication fails
   */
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
    return next()
  }
}
