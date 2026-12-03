import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import AdminEmployeesService from '#services/admin/admin_employees_service'
import type { AuditRequestContext } from '#services/admin/audit_logger'
import { MAX_PER_PAGE } from '#utils/pagination'

const listEmployeesValidator = vine.compile(
  vine.object({
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    businessId: vine.string().trim().maxLength(64).optional(),
    status: vine.enum(['active', 'inactive'] as const).optional(),
    linked: vine.boolean().optional(),
  })
)

const createEmployeeValidator = vine.compile(
  vine.object({
    businessId: vine.string().trim().minLength(1).maxLength(64),
    firstName: vine.string().trim().minLength(1).maxLength(80),
    lastName: vine.string().trim().minLength(1).maxLength(80),
    title: vine.string().trim().maxLength(120).optional().nullable(),
    phone: vine.string().trim().maxLength(20).optional().nullable(),
    status: vine.enum(['active', 'inactive'] as const).optional(),
    serviceIds: vine.array(vine.string().trim().minLength(1).maxLength(64)).optional(),
  })
)

const updateEmployeeValidator = vine.compile(
  vine.object({
    businessId: vine.string().trim().minLength(1).maxLength(64).optional(),
    firstName: vine.string().trim().minLength(1).maxLength(80).optional(),
    lastName: vine.string().trim().minLength(1).maxLength(80).optional(),
    title: vine.string().trim().maxLength(120).optional().nullable(),
    phone: vine.string().trim().maxLength(20).optional().nullable(),
    status: vine.enum(['active', 'inactive'] as const).optional(),
  })
)

const statusValidator = vine.compile(
  vine.object({
    status: vine.enum(['active', 'inactive'] as const),
  })
)

const servicesValidator = vine.compile(
  vine.object({
    serviceIds: vine.array(vine.string().trim().minLength(1).maxLength(64)),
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

export default class AdminEmployeesController {
  async index({ request, response }: HttpContext) {
    const query = await request.validateUsing(listEmployeesValidator)
    return response.ok(await new AdminEmployeesService().list(query))
  }

  async store({ auth, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(createEmployeeValidator)
    return response.created(
      await new AdminEmployeesService().create(actor.id, payload, auditCtx(request))
    )
  }

  async show({ params, response }: HttpContext) {
    return response.ok(await new AdminEmployeesService().get(params.id))
  }

  async update({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const payload = await request.validateUsing(updateEmployeeValidator)
    return response.ok(
      await new AdminEmployeesService().update(actor.id, params.id, payload, auditCtx(request))
    )
  }

  async setStatus({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { status } = await request.validateUsing(statusValidator)
    return response.ok(
      await new AdminEmployeesService().setStatus(actor.id, params.id, status, auditCtx(request))
    )
  }

  async assignServices({ auth, params, request, response }: HttpContext) {
    const actor = auth.getUserOrFail()
    const { serviceIds } = await request.validateUsing(servicesValidator)
    return response.ok(
      await new AdminEmployeesService().assignServices(
        actor.id,
        params.id,
        serviceIds,
        auditCtx(request)
      )
    )
  }

  async schedules({ params, response }: HttpContext) {
    return response.ok(await new AdminEmployeesService().getSchedule(params.id))
  }

  async bookings({ params, request, response }: HttpContext) {
    const query = await request.validateUsing(pageValidator)
    return response.ok(await new AdminEmployeesService().listBookings(params.id, query))
  }
}
