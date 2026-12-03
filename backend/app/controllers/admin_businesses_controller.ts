import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import AdminBusinessesService from '#services/admin/admin_businesses_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import { MAX_PER_PAGE } from '#utils/pagination'

const listBusinessesValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    status: vine.enum(['active', 'pending_review', 'suspended'] as const).optional(),
    categoryId: vine.string().trim().maxLength(64).optional(),
    city: vine.string().trim().maxLength(80).optional(),
    isVerified: vine.boolean().optional(),
    sortBy: vine.enum(['createdAt', 'name', 'ratingAverage'] as const).optional(),
    sortOrder: vine.enum(['asc', 'desc'] as const).optional(),
  })
)

const createBusinessValidator = vine.compile(
  vine.object({
    ownerUserId: vine.string().trim().minLength(1).maxLength(64),
    name: vine.string().trim().minLength(2).maxLength(120),
    categoryId: vine.string().trim().minLength(1).maxLength(64),
    description: vine.string().trim().maxLength(2000).optional(),
    city: vine.string().trim().maxLength(80).optional(),
    district: vine.string().trim().maxLength(80).optional(),
    street: vine.string().trim().maxLength(200).optional().nullable(),
    phone: vine.string().trim().maxLength(20).optional().nullable(),
    status: vine.enum(['active', 'pending_review', 'suspended'] as const).optional(),
    isVerified: vine.boolean().optional(),
    paymentMode: vine.enum(['online_zarinpal', 'at_venue'] as const).optional(),
    concurrentCapacity: vine.number().min(1).max(50).optional(),
  })
)

const updateBusinessValidator = vine.compile(
  vine.object({
    name: vine.string().trim().minLength(2).maxLength(120).optional(),
    categoryId: vine.string().trim().minLength(1).maxLength(64).optional(),
    description: vine.string().trim().maxLength(2000).optional(),
    city: vine.string().trim().maxLength(80).optional(),
    district: vine.string().trim().maxLength(80).optional(),
    street: vine.string().trim().maxLength(200).optional().nullable(),
    phone: vine.string().trim().maxLength(20).optional().nullable(),
    isVerified: vine.boolean().optional(),
    isFeatured: vine.boolean().optional(),
    isPopular: vine.boolean().optional(),
    paymentMode: vine.enum(['online_zarinpal', 'at_venue'] as const).optional(),
    concurrentCapacity: vine.number().min(1).max(50).optional(),
    cancelMinMinutesBeforeStart: vine.number().min(0).max(10080).optional().nullable(),
    timezone: vine.string().trim().maxLength(64).optional(),
  })
)

const businessStatusValidator = vine.compile(
  vine.object({
    status: vine.enum(['active', 'pending_review', 'suspended'] as const),
    note: vine.string().trim().maxLength(500).optional(),
  })
)

const pageValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
  })
)

function auditCtx(request: HttpContext['request']): AuditRequestContext {
  return {
    actorIp: request.ip(),
    userAgent: request.header('user-agent') ?? null,
    requestId: request.header('x-request-id') ?? null,
  }
}

export default class AdminBusinessesController {
  async index({ request, response }: HttpContext) {
    const query = await request.validateUsing(listBusinessesValidator)
    return response.ok(await new AdminBusinessesService().list(query))
  }

  async store({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(createBusinessValidator)
    return response.created(
      await new AdminBusinessesService().create(actor.id, payload, auditCtx(request))
    )
  }

  async show({ params, response }: HttpContext) {
    return response.ok(await new AdminBusinessesService().get(params.id))
  }

  async update({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(updateBusinessValidator)
    return response.ok(
      await new AdminBusinessesService().update(actor.id, params.id, payload, auditCtx(request))
    )
  }

  async setStatus({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { status, note } = await request.validateUsing(businessStatusValidator)
    return response.ok(
      await new AdminBusinessesService().setStatus(
        actor.id,
        params.id,
        status,
        note,
        auditCtx(request)
      )
    )
  }

  async destroy({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    return response.ok(
      await new AdminBusinessesService().softDelete(actor.id, params.id, auditCtx(request))
    )
  }

  async employees({ params, request, response }: HttpContext) {
    const query = await request.validateUsing(pageValidator)
    return response.ok(await new AdminBusinessesService().listEmployees(params.id, query))
  }

  async services({ params, request, response }: HttpContext) {
    const query = await request.validateUsing(pageValidator)
    return response.ok(await new AdminBusinessesService().listServices(params.id, query))
  }

  async schedules({ params, response }: HttpContext) {
    return response.ok(await new AdminBusinessesService().getSchedules(params.id))
  }

  async bookings({ params, request, response }: HttpContext) {
    const query = await request.validateUsing(pageValidator)
    return response.ok(await new AdminBusinessesService().listBookings(params.id, query))
  }

  async activity({ params, request, response }: HttpContext) {
    const query = await request.validateUsing(pageValidator)
    return response.ok(await new AdminBusinessesService().listActivity(params.id, query))
  }
}
