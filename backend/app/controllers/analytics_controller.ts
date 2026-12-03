import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import ActivityService, { ALLOWED_CLIENT_EVENTS } from '#services/analytics/activity_service'
import { analyticsLimiter } from '#utils/rate_limiter'

const ingestEventValidator = vine.compile(
  vine.object({
    eventType: vine.enum(ALLOWED_CLIENT_EVENTS),
    entityType: vine.string().trim().maxLength(64).optional(),
    entityId: vine.string().trim().maxLength(64).optional(),
    sessionId: vine.string().trim().maxLength(64).optional(),
    platform: vine.enum(['web', 'android', 'ios', 'api'] as const).optional(),
    appVersion: vine.string().trim().maxLength(32).optional(),
    metadata: vine.record(vine.any()).optional(),
  })
)

export default class AnalyticsController {
  async store({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    analyticsLimiter.hit(
      `analytics:${user.id}`,
      60,
      60_000,
      'تعداد رویدادهای ارسالی بیش از حد مجاز است.'
    )

    const payload = await request.validateUsing(ingestEventValidator)
    const event = await ActivityService.record({
      userId: user.id,
      sessionId: payload.sessionId ?? null,
      eventType: payload.eventType,
      entityType: payload.entityType ?? null,
      entityId: payload.entityId ?? null,
      metadata: (payload.metadata as Record<string, unknown> | undefined) ?? {},
      platform: payload.platform ?? 'web',
      appVersion: payload.appVersion ?? null,
      ipAddress: request.ip(),
    })

    return response.created({
      id: event.id,
      eventType: event.eventType,
      createdAt: event.createdAt.toISO(),
    })
  }
}
