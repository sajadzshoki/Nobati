import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import OwnerService from '#services/owner/owner_service'

const createBusinessValidator = vine.compile(
  vine.object({
    name: vine.string().trim(),
    categoryId: vine.string().trim(),
    description: vine.string().trim().optional(),
    city: vine.string().trim().optional(),
    district: vine.string().trim().optional(),
    phone: vine.string().trim().optional(),
  })
)

export default class OwnerController {
  async index({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new OwnerService().listOwnedBusinesses(user.id))
  }

  async show({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new OwnerService().getOwnedBusiness(user.id, params.id))
  }

  async dashboard({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new OwnerService().getDashboard(user.id, params.id))
  }

  /** Temporary (O4) — see `OwnerService.createBusiness` docblock. */
  async store({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(createBusinessValidator)
    return response.created(await new OwnerService().createBusiness(user.id, payload))
  }
}
