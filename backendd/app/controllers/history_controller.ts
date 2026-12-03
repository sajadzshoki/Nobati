import type { HttpContext } from '@adonisjs/core/http'
import BusinessDiscoveryService from '#services/businesses/business_discovery_service'

export default class HistoryController {
  async serviceSnapshot({ params, response }: HttpContext) {
    return response.ok(await new BusinessDiscoveryService().getServiceHistorySnapshot(params.id))
  }

  async employeeSnapshot({ params, response }: HttpContext) {
    return response.ok(await new BusinessDiscoveryService().getEmployeeHistorySnapshot(params.id))
  }
}
