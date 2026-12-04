import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import AdminUsersService from '#services/admin/admin_users_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import { MAX_PER_PAGE } from '#utils/pagination'

const listUsersValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    status: vine.enum(['active', 'inactive', 'suspended'] as const).optional(),
    adminRole: vine
      .enum(['super_admin', 'ops_support', 'finance_ops', 'moderator', 'none'] as const)
      .optional(),
    includeDeleted: vine.boolean().optional(),
    sortBy: vine.enum(['createdAt', 'registrationSeq', 'lastLoginAt', 'phone'] as const).optional(),
    sortOrder: vine.enum(['asc', 'desc'] as const).optional(),
  })
)

const updateUserValidator = vine.compile(
  vine.object({
    firstName: vine.string().trim().maxLength(80).optional().nullable(),
    lastName: vine.string().trim().maxLength(80).optional().nullable(),
    email: vine.string().trim().email().maxLength(255).optional().nullable(),
    marketingOptIn: vine.boolean().optional(),
    adminRole: vine
      .enum(['super_admin', 'ops_support', 'finance_ops', 'moderator'] as const)
      .optional()
      .nullable(),
  })
)

const grantAdminValidator = vine.compile(
  vine.object({
    phone: vine.string().trim().minLength(8).maxLength(20),
    adminRole: vine
      .enum(['super_admin', 'ops_support', 'finance_ops', 'moderator'] as const)
      .nullable(),
    firstName: vine.string().trim().maxLength(80).optional().nullable(),
    lastName: vine.string().trim().maxLength(80).optional().nullable(),
  })
)

const statusValidator = vine.compile(
  vine.object({
    status: vine.enum(['active', 'inactive', 'suspended'] as const),
    reason: vine.string().trim().maxLength(500).optional(),
  })
)

const subListValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    eventType: vine.string().trim().maxLength(64).optional(),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip(),
    userAgent: request.header('user-agent') ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class AdminUsersController {
  async index({ request, response }: HttpContext) {
    const query = await request.validateUsing(listUsersValidator)
    return response.ok(await new AdminUsersService().list(query))
  }

  async show({ params, response }: HttpContext) {
    return response.ok(await new AdminUsersService().get(params.id))
  }

  async update({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(updateUserValidator)
    return response.ok(
      await new AdminUsersService().update(actor, params.id, payload, auditCtx(request))
    )
  }

  async grantAdmin({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(grantAdminValidator)
    return response.ok(
      await new AdminUsersService().grantAdminByPhone(actor, payload, auditCtx(request))
    )
  }

  async setStatus({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { status, reason } = await request.validateUsing(statusValidator)
    return response.ok(
      await new AdminUsersService().setStatus(
        actor.id,
        params.id,
        status,
        reason,
        auditCtx(request)
      )
    )
  }

  async destroy({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    return response.ok(
      await new AdminUsersService().softDelete(actor.id, params.id, auditCtx(request))
    )
  }

  async activity({ params, request, response }: HttpContext) {
    const query = await request.validateUsing(subListValidator)
    return response.ok(await new AdminUsersService().listActivity(params.id, query))
  }

  async bookings({ params, request, response }: HttpContext) {
    const query = await request.validateUsing(subListValidator)
    return response.ok(await new AdminUsersService().listBookings(params.id, query))
  }

  async payments({ params, request, response }: HttpContext) {
    const query = await request.validateUsing(subListValidator)
    return response.ok(await new AdminUsersService().listPayments(params.id, query))
  }
}
