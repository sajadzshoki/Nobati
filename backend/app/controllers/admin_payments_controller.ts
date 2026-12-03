import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import AdminPaymentsService from '#services/admin/admin_payments_service'
import AdminService from '#services/admin/admin_service'
import { MAX_PER_PAGE } from '#utils/pagination'

const listValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    status: vine
      .enum([
        'initiated',
        'redirecting',
        'paid',
        'needs_refund',
        'failed',
        'expired',
        'cancelled',
        'refunded',
      ] as const)
      .optional(),
    userId: vine.string().trim().maxLength(64).optional(),
    businessId: vine.string().trim().maxLength(64).optional(),
    dateFrom: vine.string().trim().maxLength(25).optional(),
    dateTo: vine.string().trim().maxLength(25).optional(),
  })
)

export default class AdminPaymentsController {
  async index({ request, response }: HttpContext) {
    const query = await request.validateUsing(listValidator)
    return response.ok(await new AdminPaymentsService().list(query))
  }

  async show({ params, response }: HttpContext) {
    return response.ok(await new AdminService().getPaymentOps(params.id))
  }
}
