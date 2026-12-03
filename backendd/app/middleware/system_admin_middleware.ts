import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import AppException from '#exceptions/app_exception'
import { isSystemAdminUser } from '#services/admin/system_admin'

/**
 * Requires an authenticated system admin (not business owner).
 * Must be chained after `middleware.auth()`.
 */
export default class SystemAdminMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const user = ctx.auth.user
    if (!user || !isSystemAdminUser(user)) {
      throw AppException.forbidden('فقط مدیر سیستم به این بخش دسترسی دارد.')
    }
    return next()
  }
}
