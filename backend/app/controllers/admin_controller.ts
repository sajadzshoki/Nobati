import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import AdminService from '#services/admin/admin_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import { adminListQueryValidator, MAX_PER_PAGE } from '#utils/pagination'

const reviewValidator = vine.compile(
  vine.object({
    decision: vine.enum(['approve', 'reject'] as const),
    note: vine.string().trim().maxLength(500).optional(),
  })
)

const refundNoteValidator = vine.compile(
  vine.object({
    note: vine.string().trim().minLength(1).maxLength(500),
  })
)

const refundAttemptValidator = vine.compile(
  vine.object({
    note: vine.string().trim().maxLength(500).optional(),
  })
)

const auditQueryValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    actorUserId: vine.string().trim().maxLength(64).optional(),
    action: vine.string().trim().maxLength(64).optional(),
    targetType: vine.string().trim().maxLength(64).optional(),
    targetId: vine.string().trim().maxLength(64).optional(),
    dateFrom: vine.string().trim().maxLength(25).optional(),
    dateTo: vine.string().trim().maxLength(25).optional(),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip(),
    userAgent: request.header('user-agent') ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class AdminController {
  async overview({ response }: HttpContext) {
    return response.ok(await new AdminService().getOverview())
  }

  async listBusinesses({ request, response }: HttpContext) {
    const status =
      (request.input('status') as 'pending_review' | 'suspended' | 'active') || 'pending_review'
    if (request.input('page') || request.input('perPage')) {
      const query = await request.validateUsing(adminListQueryValidator)
      return response.ok(
        await new AdminService().listBusinessesPaginated(status, {
          page: query.page,
          perPage: query.perPage,
        })
      )
    }
    return response.ok(await new AdminService().listBusinessesForReview(status))
  }

  async reviewBusiness({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { decision, note } = await request.validateUsing(reviewValidator)
    return response.ok(
      await new AdminService().reviewBusiness(user.id, params.id, decision, note, auditCtx(request))
    )
  }

  async listNeedsRefund({ response }: HttpContext) {
    return response.ok(await new AdminService().listNeedsRefundPayments())
  }

  async showPayment({ params, response }: HttpContext) {
    return response.ok(await new AdminService().getPaymentOps(params.id))
  }

  async attemptRefund({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { note } = await request.validateUsing(refundAttemptValidator)
    return response.ok(
      await new AdminService().attemptRefund(user.id, params.id, note, auditCtx(request))
    )
  }

  async addRefundNote({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { note } = await request.validateUsing(refundNoteValidator)
    return response.ok(
      await new AdminService().addRefundNote(user.id, params.id, note, auditCtx(request))
    )
  }

  async listAudit({ request, response }: HttpContext) {
    const query = await request.validateUsing(auditQueryValidator)
    if (
      request.input('page') ||
      request.input('perPage') ||
      query.actorUserId ||
      query.action ||
      query.dateFrom ||
      query.dateTo ||
      query.q
    ) {
      return response.ok(await new AdminService().listAuditPaginated(query))
    }
    return response.ok(await new AdminService().listAudit(query.targetType, query.targetId))
  }
}
