import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import AdminProfessionsService from '#services/admin/admin_professions_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import { MAX_PER_PAGE } from '#utils/pagination'

const listValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    isActive: vine.boolean().optional(),
    categoryId: vine.string().trim().maxLength(64).optional(),
  })
)

const createValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(1).maxLength(120),
    slug: vine.string().trim().minLength(1).maxLength(120),
    description: vine.string().trim().maxLength(1000).optional(),
    isActive: vine.boolean().optional(),
    sortOrder: vine.number().min(0).max(10000).optional(),
    categoryIds: vine.array(vine.string().trim().minLength(1).maxLength(64)).optional(),
  })
)

const updateValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(1).maxLength(120).optional(),
    slug: vine.string().trim().minLength(1).maxLength(120).optional(),
    description: vine.string().trim().maxLength(1000).optional(),
    isActive: vine.boolean().optional(),
    sortOrder: vine.number().min(0).max(10000).optional(),
    categoryIds: vine.array(vine.string().trim().minLength(1).maxLength(64)).optional(),
  })
)

const statusValidator = vine.compile(
  vine.object({
    isActive: vine.boolean(),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip(),
    userAgent: request.header('user-agent') ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class AdminProfessionsController {
  async index({ request, response }: HttpContext) {
    const query = await request.validateUsing(listValidator)
    return response.ok(await new AdminProfessionsService().list(query))
  }

  async store({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(createValidator)
    return response.created(
      await new AdminProfessionsService().create(actor.id, payload, auditCtx(request))
    )
  }

  async update({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(updateValidator)
    return response.ok(
      await new AdminProfessionsService().update(actor.id, params.id, payload, auditCtx(request))
    )
  }

  async setStatus({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { isActive } = await request.validateUsing(statusValidator)
    return response.ok(
      await new AdminProfessionsService().setStatus(
        actor.id,
        params.id,
        isActive,
        auditCtx(request)
      )
    )
  }

  async destroy({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    return response.ok(
      await new AdminProfessionsService().softDelete(actor.id, params.id, auditCtx(request))
    )
  }
}
