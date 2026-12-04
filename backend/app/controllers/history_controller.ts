import type { HttpContext } from '@adonisjs/core/http'
import BusinessDiscoveryService from '#services/businesses/business_discovery_service'
import { isSystemAdminUser } from '#services/admin/system_admin'

export default class HistoryController {
  async serviceSnapshot({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const snapshot = await new BusinessDiscoveryService().getServiceHistorySnapshot(
      params.id,
      user.id,
      isSystemAdminUser(user)
    )
    if (!snapshot) {
      return response.notFound({
        error: { code: 'NOT_FOUND', message: 'سرویس یافت نشد.', field: null },
      })
    }
    return response.ok(snapshot)
  }

  async employeeSnapshot({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const snapshot = await new BusinessDiscoveryService().getEmployeeHistorySnapshot(
      params.id,
      user.id,
      isSystemAdminUser(user)
    )
    if (!snapshot) {
      return response.notFound({
        error: { code: 'NOT_FOUND', message: 'پرسنل یافت نشد.', field: null },
      })
    }
    return response.ok(snapshot)
  }
}
