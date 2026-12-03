import type { HttpContext } from '@adonisjs/core/http'
import BookingService from '#services/bookings/booking_service'
import vine from '@vinejs/vine'

const bookingValidator = vine.compile(
  vine.object({
    businessId: vine.string(),
    serviceId: vine.string(),
    employeeId: vine.string().optional().nullable(),
    start: vine.string(),
    end: vine.string(),
    price: vine.number().optional(),
    notes: vine.string().maxLength(300).optional(),
    discountCode: vine.string().trim().maxLength(64).optional(),
  })
)

export default class BookingsController {
  async mine({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const scope = (request.input('scope') ?? 'upcoming') as 'upcoming' | 'past'
    const result = await new BookingService().listMine(user.id, scope, {
      page: request.input('page') ? Number(request.input('page')) : undefined,
      perPage: request.input('perPage') ? Number(request.input('perPage')) : undefined,
    })
    if (request.input('paginated') === 'true') {
      return response.ok(result)
    }
    return response.ok(result.items)
  }

  async show({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new BookingService().getById(user.id, params.id))
  }

  async validate({ request, response }: HttpContext) {
    const payload = await request.validateUsing(bookingValidator)
    return response.ok(await new BookingService().validateDraft(payload))
  }

  async store({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(bookingValidator)
    return response.ok(await new BookingService().create(user.id, payload))
  }

  async cancel({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new BookingService().cancel(user.id, params.id, request.input('reason'))
    )
  }

  async reschedule({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new BookingService().reschedule(
        user.id,
        params.id,
        request.input('newStart'),
        request.input('newEnd')
      )
    )
  }
}
