import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

type ErrorBody = {
  error: {
    code: string
    message: string
    field: string | null
    retryAfter?: number
  }
}

/**
 * Domain/API error with Persian user-facing message.
 * Stack traces stay in server logs via the exception handler — never in JSON.
 */
export default class AppException extends Exception {
  declare code: string
  field: string | null
  retryAfter?: number

  constructor(
    message: string,
    options: {
      status?: number
      code: string
      field?: string | null
      retryAfter?: number
    }
  ) {
    super(message, { status: options.status ?? 400, code: options.code })
    this.field = options.field ?? null
    this.retryAfter = options.retryAfter
  }

  async handle(error: this, ctx: HttpContext) {
    const body: ErrorBody = {
      error: {
        code: error.code,
        message: error.message,
        field: error.field,
        ...(error.retryAfter !== undefined ? { retryAfter: error.retryAfter } : {}),
      },
    }
    if (error.status === 429 && error.retryAfter !== undefined) {
      ctx.response.header('Retry-After', String(error.retryAfter))
    }
    return ctx.response.status(error.status).json(body)
  }

  static validation(message: string, field: string | null = null) {
    return new AppException(message, { status: 422, code: 'VALIDATION_ERROR', field })
  }

  static unauthorized(message = 'لطفاً وارد حساب خود شوید.') {
    return new AppException(message, { status: 401, code: 'UNAUTHORIZED' })
  }

  static forbidden(message = 'دسترسی ندارید.') {
    return new AppException(message, { status: 403, code: 'FORBIDDEN' })
  }

  static notFound(message = 'مورد درخواست‌شده پیدا نشد.') {
    return new AppException(message, { status: 404, code: 'NOT_FOUND' })
  }

  static conflict(code: string, message: string, field: string | null = null) {
    return new AppException(message, { status: 409, code, field })
  }

  static rateLimited(message = 'کمی صبر کنید و دوباره تلاش کنید.', retryAfter?: number) {
    const err = new AppException(message, { status: 429, code: 'RATE_LIMIT' })
    ;(err as AppException & { retryAfter?: number }).retryAfter = retryAfter
    return err
  }

  static server(message = 'خطای داخلی رخ داد. لطفاً دوباره تلاش کنید.') {
    return new AppException(message, { status: 500, code: 'SERVER_ERROR' })
  }
}
