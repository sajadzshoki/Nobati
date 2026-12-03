import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import AdminCategoriesService from '#services/admin/admin_categories_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import { MAX_PER_PAGE } from '#utils/pagination'

const listValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    isActive: vine.boolean().optional(),
    parentId: vine.string().trim().maxLength(64).optional(),
  })
)

const createValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(1).maxLength(120),
    slug: vine.string().trim().minLength(1).maxLength(120),
    icon: vine.string().trim().maxLength(64).optional(),
    sortOrder: vine.number().min(0).max(10000).optional(),
    parentId: vine.string().trim().maxLength(64).optional().nullable(),
    isActive: vine.boolean().optional(),
    imageUrl: vine.string().trim().maxLength(1024).optional().nullable(),
    professionIds: vine.array(vine.string().trim().minLength(1).maxLength(64)).optional(),
  })
)

const updateValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(1).maxLength(120).optional(),
    slug: vine.string().trim().minLength(1).maxLength(120).optional(),
    icon: vine.string().trim().maxLength(64).optional(),
    sortOrder: vine.number().min(0).max(10000).optional(),
    parentId: vine.string().trim().maxLength(64).optional().nullable(),
    isActive: vine.boolean().optional(),
    imageUrl: vine.string().trim().maxLength(1024).optional().nullable(),
    professionIds: vine.array(vine.string().trim().minLength(1).maxLength(64)).optional(),
  })
)

const statusValidator = vine.compile(
  vine.object({
    isActive: vine.boolean(),
  })
)

const reorderValidator = vine.compile(
  vine.object({
    items: vine.array(
      vine.object({
        id: vine.string().trim().minLength(1).maxLength(64),
        sortOrder: vine.number().min(0).max(10000),
      })
    ),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip(),
    userAgent: request.header('user-agent') ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class AdminCategoriesController {
  async index({ request, response }: HttpContext) {
    const query = await request.validateUsing(listValidator)
    return response.ok(await new AdminCategoriesService().list(query))
  }

  async store({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(createValidator)
    return response.created(
      await new AdminCategoriesService().create(actor.id, payload, auditCtx(request))
    )
  }

  async update({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(updateValidator)
    return response.ok(
      await new AdminCategoriesService().update(actor.id, params.id, payload, auditCtx(request))
    )
  }

  async setStatus({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { isActive } = await request.validateUsing(statusValidator)
    return response.ok(
      await new AdminCategoriesService().setStatus(actor.id, params.id, isActive, auditCtx(request))
    )
  }

  async reorder({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { items } = await request.validateUsing(reorderValidator)
    return response.ok(
      await new AdminCategoriesService().reorder(actor.id, items, auditCtx(request))
    )
  }

  async destroy({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    return response.ok(
      await new AdminCategoriesService().softDelete(actor.id, params.id, auditCtx(request))
    )
  }
}
