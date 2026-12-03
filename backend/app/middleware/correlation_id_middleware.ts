import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { newId } from '#utils/id'

export default class CorrelationIdMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    const incoming = request.header('x-request-id')?.trim()
    const requestId = incoming && incoming.length <= 128 ? incoming : newId()
    request.request.headers['x-request-id'] = requestId
    response.header('X-Request-Id', requestId)
    await next()
  }
}
