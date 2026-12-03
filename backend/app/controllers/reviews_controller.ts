import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import ReviewService from '#services/content/review_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import type { ReviewStatus } from '#models/review'
import { MAX_PER_PAGE } from '#utils/pagination'

const createReviewValidator = vine.compile(
  vine.object({
    rating: vine.number().min(1).max(5),
    comment: vine.string().trim().minLength(3).maxLength(1500),
    bookingId: vine.string().trim().nullable().optional(),
  })
)

const moderateValidator = vine.compile(
  vine.object({
    decision: vine.enum(['approved', 'rejected'] as const),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip() ?? null,
    userAgent: request.header('user-agent')?.slice(0, 512) ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class ReviewsController {
  private service = new ReviewService()

  async listForBusiness({ params, response }: HttpContext) {
    return response.ok(await this.service.listForBusiness(params.id))
  }

  async createForBusiness({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const data = await request.validateUsing(createReviewValidator)
    return response.created(await this.service.createForBusiness(user.id, params.id, data))
  }

  async listAdmin({ request, response }: HttpContext) {
    const status = request.input('status') as ReviewStatus | undefined
    const businessId = request.input('businessId') as string | undefined
    const page = Number(request.input('page') || 1)
    const perPage = Math.min(MAX_PER_PAGE, Number(request.input('perPage') || 20))
    return response.ok(await this.service.listAdmin({ status, businessId, page, perPage }))
  }

  async moderate({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { decision } = await request.validateUsing(moderateValidator)
    return response.ok(
      await this.service.moderate(actor.id, params.id, decision, auditCtx(request))
    )
  }
}
