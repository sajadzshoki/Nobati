import { describe, expect, it } from 'vitest'
import { mapHttpError } from '~/services/api/http-client'
import { ServiceError } from '~/utils/errors'

describe('mapHttpError', () => {
  it('maps a missing status (no response at all) to a network error', () => {
    const error = mapHttpError(undefined)
    expect(error).toBeInstanceOf(ServiceError)
    expect(error.code).toBe('NETWORK_ERROR')
    expect(error.status).toBe(0)
  })

  it('maps 401 to unauthorized, using the backend message when present', () => {
    const error = mapHttpError(401, { error: { code: 'UNAUTHORIZED', message: 'لطفاً وارد حساب خود شوید.' } })
    expect(error.code).toBe('UNAUTHORIZED')
    expect(error.status).toBe(401)
    expect(error.message).toBe('لطفاً وارد حساب خود شوید.')
  })

  it('maps 403 to forbidden', () => {
    const error = mapHttpError(403, { error: { message: 'دسترسی ندارید.' } })
    expect(error.code).toBe('FORBIDDEN')
    expect(error.status).toBe(403)
  })

  it('maps 404 to notFound', () => {
    const error = mapHttpError(404)
    expect(error.code).toBe('NOT_FOUND')
    expect(error.status).toBe(404)
  })

  it('maps 409 to conflict, preserving the backend domain code as message fallback', () => {
    const error = mapHttpError(409, { error: { code: 'ALREADY_PAID', message: 'این نوبت قبلاً پرداخت شده است.' } })
    expect(error.code).toBe('CONFLICT')
    expect(error.status).toBe(409)
    expect(error.message).toBe('این نوبت قبلاً پرداخت شده است.')
  })

  it('maps 422 to validation', () => {
    const error = mapHttpError(422, { error: { message: 'شماره موبایل معتبر وارد کنید.', field: 'phone' } })
    expect(error.code).toBe('VALIDATION_ERROR')
    expect(error.status).toBe(422)
  })

  it('maps unknown status codes to a server error carrying the http status', () => {
    const error = mapHttpError(500, { error: { code: 'SERVER_ERROR', message: 'خطای داخلی رخ داد.' } })
    expect(error.status).toBe(500)
    expect(error.message).toBe('خطای داخلی رخ داد.')
  })

  it('falls back to a generic Persian message when the body has none', () => {
    const error = mapHttpError(500)
    expect(error.message.length).toBeGreaterThan(0)
  })
})
