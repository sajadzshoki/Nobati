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

const updateBusinessValidator = vine.compile(
  vine.object({
    name: vine.string().trim().optional(),
    categoryId: vine.string().trim().optional(),
    description: vine.string().trim().optional(),
    city: vine.string().trim().optional(),
    district: vine.string().trim().optional(),
    street: vine.string().trim().nullable().optional(),
    phone: vine.string().trim().nullable().optional(),
    cancelMinMinutesBeforeStart: vine.number().nullable().optional(),
    concurrentCapacity: vine.number().optional(),
    paymentMode: vine.enum(['online_zarinpal', 'at_venue']).optional(),
    timezone: vine.string().trim().optional(),
  })
)

const cancelBookingValidator = vine.compile(
  vine.object({
    reason: vine.string().trim().maxLength(300).optional(),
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

  async store({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(createBusinessValidator)
    return response.created(await new OwnerService().createBusiness(user.id, payload))
  }

  async update({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(updateBusinessValidator)
    return response.ok(await new OwnerService().updateBusiness(user.id, params.id, payload))
  }

  async bookings({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new OwnerService().listBookings(user.id, params.id, {
        status: request.input('status'),
        date: request.input('date'),
        employeeId: request.input('employeeId'),
        q: request.input('q'),
        page: request.input('page') ? Number(request.input('page')) : undefined,
        perPage: request.input('perPage') ? Number(request.input('perPage')) : undefined,
      })
    )
  }

  async confirmBooking({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new OwnerService().confirmBooking(user.id, params.id, params.bookingId)
    )
  }

  async cancelBooking({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(cancelBookingValidator)
    return response.ok(
      await new OwnerService().cancelBooking(user.id, params.id, params.bookingId, payload.reason)
    )
  }

  async completeBooking({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new OwnerService().completeBooking(user.id, params.id, params.bookingId)
    )
  }

  async noShowBooking({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new OwnerService().markNoShowBooking(user.id, params.id, params.bookingId)
    )
  }
}
