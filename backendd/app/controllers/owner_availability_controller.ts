import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import availabilityConfig from '#config/availability'
import AvailabilityManagementService from '#services/owner/availability_management_service'

const intervalValidator = vine.object({
  start: vine.string().trim(),
  end: vine.string().trim(),
})

const dayValidator = vine.object({
  weekday: vine.enum(availabilityConfig.weekdayOrder),
  enabled: vine.boolean(),
  intervals: vine.array(intervalValidator),
})

const saveBusinessValidator = vine.compile(
  vine.object({
    days: vine.array(dayValidator),
  })
)

const saveEmployeeValidator = vine.compile(
  vine.object({
    source: vine.enum(['business-default', 'custom'] as const),
    days: vine.array(dayValidator).optional(),
  })
)

export default class OwnerAvailabilityController {
  async getBusiness({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new AvailabilityManagementService().getBusiness(user.id, params.businessId)
    )
  }

  async saveBusiness({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { days } = await request.validateUsing(saveBusinessValidator)
    return response.ok(
      await new AvailabilityManagementService().saveBusiness(user.id, params.businessId, days)
    )
  }

  async listEmployees({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new AvailabilityManagementService().listEmployees(user.id, params.businessId)
    )
  }

  async getEmployee({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new AvailabilityManagementService().getEmployee(
        user.id,
        params.businessId,
        params.employeeId
      )
    )
  }

  async saveEmployee({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(saveEmployeeValidator)
    return response.ok(
      await new AvailabilityManagementService().saveEmployee(
        user.id,
        params.businessId,
        params.employeeId,
        payload
      )
    )
  }

  async resetEmployee({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new AvailabilityManagementService().resetEmployeeToBusinessDefault(
        user.id,
        params.businessId,
        params.employeeId
      )
    )
  }
}
