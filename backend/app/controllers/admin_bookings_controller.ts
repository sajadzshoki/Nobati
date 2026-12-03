import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import AdminBookingsService from '#services/admin/admin_bookings_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import { MAX_PER_PAGE } from '#utils/pagination'

const listValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    status: vine
      .enum(['pending', 'confirmed', 'cancelled', 'completed', 'no_show'] as const)
      .optional(),
    paymentStatus: vine
      .enum(['unpaid', 'pending', 'paid', 'failed', 'refunded', 'expired', 'needs_refund'] as const)
      .optional(),
    businessId: vine.string().trim().maxLength(64).optional(),
    employeeId: vine.string().trim().maxLength(64).optional(),
    customerId: vine.string().trim().maxLength(64).optional(),
    dateFrom: vine.string().trim().maxLength(25).optional(),
    dateTo: vine.string().trim().maxLength(25).optional(),
    conflictsOnly: vine.boolean().optional(),
  })
)

const cancelValidator = vine.compile(
  vine.object({
    reason: vine.string().trim().maxLength(500).optional(),
  })
)

const rescheduleValidator = vine.compile(
  vine.object({
    start: vine.string().trim().minLength(10).maxLength(64),
    end: vine.string().trim().minLength(10).maxLength(64),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip(),
    userAgent: request.header('user-agent') ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class AdminBookingsController {
  async index({ request, response }: HttpContext) {
    const query = await request.validateUsing(listValidator)
    return response.ok(await new AdminBookingsService().list(query))
  }

  async show({ params, response }: HttpContext) {
    return response.ok(await new AdminBookingsService().get(params.id))
  }

  async cancel({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { reason } = await request.validateUsing(cancelValidator)
    return response.ok(
      await new AdminBookingsService().cancel(actor.id, params.id, reason, auditCtx(request))
    )
  }

  async reschedule({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { start, end } = await request.validateUsing(rescheduleValidator)
    return response.ok(
      await new AdminBookingsService().reschedule(
        actor.id,
        params.id,
        start,
        end,
        auditCtx(request)
      )
    )
  }
}
