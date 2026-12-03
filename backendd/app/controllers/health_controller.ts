import type { HttpContext } from '@adonisjs/core/http'

export default class HealthController {
  /**
   * Liveness probe for phase 0 — no dependency checks on the response body.
   * Database connectivity is verified via migrations / later readiness probes.
   */
  async handle({ response }: HttpContext) {
    return response.ok({
      status: 'ok',
      service: 'vaqtino-back',
      timestamp: new Date().toISOString(),
    })
  }
}
