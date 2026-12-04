import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import NotificationService from '#services/content/notification_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import { MAX_PER_PAGE } from '#utils/pagination'

const broadcastValidator = vine.compile(
  vine.object({
    userIds: vine.array(vine.string().trim()).optional(),
    type: vine.enum(['booking', 'payment', 'campaign', 'support', 'system'] as const).optional(),
    title: vine.string().trim().minLength(2).maxLength(160),
    body: vine.string().trim().minLength(2).maxLength(1000),
    actionUrl: vine.string().trim().maxLength(512).nullable().optional(),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip() ?? null,
    userAgent: request.header('user-agent')?.slice(0, 512) ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class NotificationsController {
  private service = new NotificationService()

  async listMine({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const page = Number(request.input('page') || 1)
    const perPage = Math.min(MAX_PER_PAGE, Number(request.input('perPage') || 20))
    return response.ok(await this.service.listMine(user.id, { page, perPage }))
  }

  async unreadCount({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok({ count: await this.service.unreadCount(user.id) })
  }

  async markRead({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await this.service.markRead(user.id, params.id))
  }

  async markAllRead({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await this.service.markAllRead(user.id))
  }

  async adminBroadcast({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const data = await request.validateUsing(broadcastValidator)
    return response.ok(await this.service.broadcast(actor.id, data, auditCtx(request)))
  }
}
