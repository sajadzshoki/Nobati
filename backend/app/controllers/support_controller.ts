import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import SupportService from '#services/content/support_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import type { TicketStatus } from '#models/support_ticket'
import { MAX_PER_PAGE } from '#utils/pagination'

const createTicketValidator = vine.compile(
  vine.object({
    subject: vine.string().trim().minLength(3).maxLength(200),
    category: vine.enum(['booking', 'payment', 'account', 'business', 'other'] as const).optional(),
    message: vine.string().trim().minLength(5).maxLength(2000),
  })
)

const replyTicketValidator = vine.compile(
  vine.object({
    status: vine.enum(['open', 'in_progress', 'resolved', 'closed'] as const),
    adminReply: vine.string().trim().maxLength(2000).optional(),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip() ?? null,
    userAgent: request.header('user-agent')?.slice(0, 512) ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class SupportController {
  private service = new SupportService()

  async listMine({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const page = Number(request.input('page') || 1)
    const perPage = Math.min(MAX_PER_PAGE, Number(request.input('perPage') || 20))
    return response.ok(await this.service.listMine(user.id, { page, perPage }))
  }

  async create({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const data = await request.validateUsing(createTicketValidator)
    return response.created(await this.service.create(user.id, data))
  }

  async listAdmin({ request, response }: HttpContext) {
    const status = request.input('status') as TicketStatus | undefined
    const q = request.input('q') as string | undefined
    const page = Number(request.input('page') || 1)
    const perPage = Math.min(MAX_PER_PAGE, Number(request.input('perPage') || 20))
    return response.ok(await this.service.listAdmin({ status, q, page, perPage }))
  }

  async reply({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const data = await request.validateUsing(replyTicketValidator)
    return response.ok(await this.service.reply(actor.id, params.id, data, auditCtx(request)))
  }
}
