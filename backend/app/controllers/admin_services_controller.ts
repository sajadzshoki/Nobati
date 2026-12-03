import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import AdminServicesService from '#services/admin/admin_services_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import { MAX_PER_PAGE } from '#utils/pagination'

const listValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    businessId: vine.string().trim().maxLength(64).optional(),
    status: vine.enum(['active', 'inactive'] as const).optional(),
    paymentMode: vine.enum(['online_zarinpal', 'at_venue', 'inherit'] as const).optional(),
  })
)

const updateValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(1).maxLength(120).optional(),
    description: vine.string().trim().maxLength(1000).optional().nullable(),
    durationMinutes: vine.number().min(5).max(480).optional(),
    price: vine.number().min(0).max(500_000_000).optional(),
    status: vine.enum(['active', 'inactive'] as const).optional(),
    paymentMode: vine.enum(['online_zarinpal', 'at_venue', 'inherit'] as const).optional(),
  })
)

const statusValidator = vine.compile(
  vine.object({
    status: vine.enum(['active', 'inactive'] as const),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip(),
    userAgent: request.header('user-agent') ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class AdminServicesController {
  async index({ request, response }: HttpContext) {
    const query = await request.validateUsing(listValidator)
    return response.ok(await new AdminServicesService().list(query))
  }

  async update({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(updateValidator)
    return response.ok(
      await new AdminServicesService().update(actor.id, params.id, payload, auditCtx(request))
    )
  }

  async setStatus({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { status } = await request.validateUsing(statusValidator)
    return response.ok(
      await new AdminServicesService().setStatus(actor.id, params.id, status, auditCtx(request))
    )
  }
}
