import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import ServiceManagementService from '#services/owner/service_management_service'

const serviceInputValidator = vine.compile(
  vine.object({
    name: vine.string().trim(),
    description: vine.string().trim().optional(),
    durationMinutes: vine.number(),
    price: vine.number(),
    status: vine.enum(['active', 'inactive'] as const),
  })
)

const statusValidator = vine.compile(
  vine.object({
    status: vine.enum(['active', 'inactive'] as const),
  })
)

export default class OwnerServicesController {
  async index({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new ServiceManagementService().list(user.id, params.businessId))
  }

  async show({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new ServiceManagementService().get(user.id, params.businessId, params.id)
    )
  }

  async store({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(serviceInputValidator)
    return response.created(
      await new ServiceManagementService().create(user.id, params.businessId, payload)
    )
  }

  async update({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(serviceInputValidator)
    return response.ok(
      await new ServiceManagementService().update(user.id, params.businessId, params.id, payload)
    )
  }

  async setStatus({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { status } = await request.validateUsing(statusValidator)
    return response.ok(
      await new ServiceManagementService().setStatus(user.id, params.businessId, params.id, status)
    )
  }

  async destroy({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    await new ServiceManagementService().remove(user.id, params.businessId, params.id)
    return response.noContent()
  }
}
