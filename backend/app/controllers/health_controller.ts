import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import env from '#start/env'
import { getObjectStorage } from '#services/storage/object_storage'

export default class HealthController {
  /**
   * Liveness probe — no dependency checks on the response body.
   */
  async handle({ response }: HttpContext) {
    return response.ok({
      status: 'ok',
      service: 'nobati-back',
      timestamp: new Date().toISOString(),
    })
  }

  /**
   * Readiness probe — checks PostgreSQL (and MinIO when MINIO_DRIVER=minio).
   * Returns 503 if any required dependency is unreachable.
   */
  async ready({ response }: HttpContext) {
    const checks: Record<string, 'ok' | 'error'> = {
      database: 'error',
      storage: 'ok',
    }

    try {
      await db.rawQuery('SELECT 1')
      checks.database = 'ok'
    } catch {
      checks.database = 'error'
    }

    if (env.get('MINIO_DRIVER') === 'minio') {
      try {
        const storage = getObjectStorage() as unknown as { ensureBucket?: () => Promise<void> }
        if (typeof storage.ensureBucket === 'function') {
          await storage.ensureBucket()
        }
        checks.storage = 'ok'
      } catch {
        checks.storage = 'error'
      }
    }

    const healthy = checks.database === 'ok' && checks.storage === 'ok'
    const payload = {
      status: healthy ? 'ready' : 'not_ready',
      service: 'nobati-back',
      checks,
      timestamp: new Date().toISOString(),
    }
    return healthy ? response.ok(payload) : response.status(503).json(payload)
  }
}
