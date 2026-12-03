import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import AppException from '#exceptions/app_exception'
import type { AdminRole } from '#models/user'
import { hasAdminPermission, isSystemAdminUser } from '#services/admin/system_admin'

/**
 * Requires an authenticated system admin (not business owner).
 * Optionally enforces a list of permitted `AdminRole`s (`super_admin` always passes).
 * Must be chained after `middleware.auth()`.
 */
export default class SystemAdminMiddleware {
  async handle(ctx: HttpContext, next: NextFn, options?: { roles?: AdminRole[] }) {
    const user = ctx.auth.user
    if (!user || !isSystemAdminUser(user)) {
      throw AppException.forbidden('فقط مدیر سیستم به این بخش دسترسی دارد.')
    }
    if (options?.roles && options.roles.length > 0 && !hasAdminPermission(user, options.roles)) {
      throw AppException.forbidden('نقش مدیریتی شما مجوز انجام این عملیات را ندارد.')
    }
    return next()
  }
}
