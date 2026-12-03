import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import AdminService from '#services/admin/admin_service'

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

export default class AdminController {
  async listBusinesses({ request, response }: HttpContext) {
    const status =
      (request.input('status') as 'pending_review' | 'suspended' | 'active') || 'pending_review'
    return response.ok(await new AdminService().listBusinessesForReview(status))
  }

  async reviewBusiness({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { decision, note } = await request.validateUsing(reviewValidator)
    return response.ok(await new AdminService().reviewBusiness(user.id, params.id, decision, note))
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
    return response.ok(await new AdminService().attemptRefund(user.id, params.id, note))
  }

  async addRefundNote({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { note } = await request.validateUsing(refundNoteValidator)
    return response.ok(await new AdminService().addRefundNote(user.id, params.id, note))
  }

  async listAudit({ request, response }: HttpContext) {
    return response.ok(
      await new AdminService().listAudit(request.input('targetType'), request.input('targetId'))
    )
  }
}
