import type { HttpContext } from '@adonisjs/core/http'
import BusinessDiscoveryService from '#services/businesses/business_discovery_service'
import AvailabilityQueryService from '#services/availability/availability_query_service'

export default class BusinessesController {
  async index({ request, response }: HttpContext) {
    const svc = new BusinessDiscoveryService()
    return response.ok(
      await svc.list({
        search: request.input('search'),
        categoryId: request.input('categoryId'),
        page: Number(request.input('page') ?? 1),
        perPage: Number(request.input('perPage') ?? 50),
      })
    )
  }

  async categories({ response }: HttpContext) {
    return response.ok(await new BusinessDiscoveryService().listCategories())
  }

  async featured({ response }: HttpContext) {
    return response.ok(await new BusinessDiscoveryService().listFeatured())
  }

  async popular({ response }: HttpContext) {
    return response.ok(await new BusinessDiscoveryService().listPopular())
  }

  async nearby({ request, response }: HttpContext) {
    return response.ok(
      await new BusinessDiscoveryService().listNearby({
        lat: request.input('lat'),
        lng: request.input('lng'),
        limit: request.input('limit') ? Number(request.input('limit')) : undefined,
      })
    )
  }

  async show({ params, response }: HttpContext) {
    const business = await new BusinessDiscoveryService().getById(params.id)
    if (!business) {
      return response.notFound({
        error: { code: 'NOT_FOUND', message: 'کسب‌وکار پیدا نشد.', field: null },
      })
    }
    return response.ok(business)
  }

  async services({ params, response }: HttpContext) {
    return response.ok(await new BusinessDiscoveryService().listServices(params.id))
  }

  async employees({ params, response }: HttpContext) {
    return response.ok(await new BusinessDiscoveryService().listEmployees(params.id))
  }

  async availability({ params, request, response }: HttpContext) {
    const date = request.input('date')
    if (!date) {
      return response.status(422).json({
        error: { code: 'VALIDATION_ERROR', message: 'تاریخ الزامی است.', field: 'date' },
      })
    }
    return response.ok(
      await new AvailabilityQueryService().getDayAvailability({
        businessId: params.id,
        date,
        serviceId: request.input('serviceId'),
        employeeId: request.input('employeeId'),
      })
    )
  }

  async availabilityRange({ params, request, response }: HttpContext) {
    const from = request.input('from')
    const to = request.input('to')
    if (!from || !to) {
      return response.status(422).json({
        error: { code: 'VALIDATION_ERROR', message: 'بازهٔ تاریخ الزامی است.', field: 'from' },
      })
    }
    const dates: string[] = []
    let cursor = from as string
    while (cursor <= to && dates.length < 31) {
      dates.push(cursor)
      const [y, m, d] = cursor.split('-').map(Number)
      const next = new Date(Date.UTC(y, m - 1, d + 1))
      cursor = next.toISOString().slice(0, 10)
    }
    return response.ok(
      await new AvailabilityQueryService().getDateAvailability(params.id, dates, {
        serviceId: request.input('serviceId'),
        employeeId: request.input('employeeId'),
      })
    )
  }

  async slots({ params, request, response }: HttpContext) {
    return response.ok(
      await new AvailabilityQueryService().getSlots({
        businessId: params.id,
        date: request.input('date'),
        serviceId: request.input('serviceId'),
        employeeId: request.input('employeeId'),
      })
    )
  }
}
