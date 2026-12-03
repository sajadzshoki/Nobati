import app from '@adonisjs/core/services/app'
import { errors as authErrors } from '@adonisjs/auth'
import { errors as vineErrors } from '@vinejs/vine'
import { ExceptionHandler, type HttpContext } from '@adonisjs/core/http'
import AppException from '#exceptions/app_exception'

export default class HttpExceptionHandler extends ExceptionHandler {
  /**
   * Never dump stacks to the client — even in development JSON API mode.
   * Stacks still go to logs via `report`.
   */
  protected debug = false

  async handle(error: unknown, ctx: HttpContext) {
    if (error instanceof AppException) {
      return error.handle(error, ctx)
    }

    if (error instanceof authErrors.E_UNAUTHORIZED_ACCESS) {
      return ctx.response.status(401).json({
        error: {
          code: 'UNAUTHORIZED',
          message: 'لطفاً وارد حساب خود شوید.',
          field: null,
        },
      })
    }

    if (error instanceof vineErrors.E_VALIDATION_ERROR) {
      const first = error.messages?.[0]
      return ctx.response.status(422).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: first?.message ?? 'اطلاعات واردشده معتبر نیست.',
          field: first?.field ?? null,
        },
      })
    }

    if (
      typeof error === 'object' &&
      error &&
      'code' in error &&
      (error as { code?: string }).code === 'E_ROUTE_NOT_FOUND'
    ) {
      return ctx.response.status(404).json({
        error: {
          code: 'NOT_FOUND',
          message: 'مسیر درخواست‌شده پیدا نشد.',
          field: null,
        },
      })
    }

    return ctx.response.status(500).json({
      error: {
        code: 'SERVER_ERROR',
        message: 'خطای داخلی رخ داد. لطفاً دوباره تلاش کنید.',
        field: null,
      },
    })
  }

  async report(error: unknown, ctx: HttpContext) {
    if (error instanceof AppException && error.status < 500) {
      return
    }
    if (!app.inProduction && error instanceof Error) {
      ctx.logger.error({ err: error }, error.message)
    }
    return super.report(error, ctx)
  }
}
