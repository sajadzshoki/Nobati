import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import EmployeeManagementService from '#services/owner/employee_management_service'

const employeeInputValidator = vine.compile(
  vine.object({
    firstName: vine.string().trim(),
    lastName: vine.string().trim(),
    title: vine.string().trim().optional(),
    phone: vine.string().trim().optional(),
    avatarUrl: vine.string().trim().nullable().optional(),
    status: vine.enum(['active', 'inactive'] as const),
    serviceIds: vine.array(vine.string().trim()).optional(),
  })
)

const statusValidator = vine.compile(
  vine.object({
    status: vine.enum(['active', 'inactive'] as const),
  })
)

const assignServicesValidator = vine.compile(
  vine.object({
    serviceIds: vine.array(vine.string().trim()),
  })
)

/** Temporary (O3) — see `EmployeeManagementService.linkAccount` docblock. */
const linkValidator = vine.compile(
  vine.object({
    phone: vine.string().trim(),
  })
)

export default class OwnerEmployeesController {
  async index({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new EmployeeManagementService().list(user.id, params.businessId))
  }

  async show({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new EmployeeManagementService().get(user.id, params.businessId, params.id)
    )
  }

  async store({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(employeeInputValidator)
    return response.created(
      await new EmployeeManagementService().create(user.id, params.businessId, {
        ...payload,
        serviceIds: payload.serviceIds ?? [],
      })
    )
  }

  async update({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(employeeInputValidator)
    return response.ok(
      await new EmployeeManagementService().update(user.id, params.businessId, params.id, {
        ...payload,
        serviceIds: payload.serviceIds ?? [],
      })
    )
  }

  async setStatus({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { status } = await request.validateUsing(statusValidator)
    return response.ok(
      await new EmployeeManagementService().setStatus(user.id, params.businessId, params.id, status)
    )
  }

  async assignServices({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { serviceIds } = await request.validateUsing(assignServicesValidator)
    return response.ok(
      await new EmployeeManagementService().assignServices(
        user.id,
        params.businessId,
        params.id,
        serviceIds
      )
    )
  }

  /**
   * Temporary (O3): finds an existing user by phone and links them — no
   * invite/OTP flow yet. Disabled by default; see
   * `EmployeeManagementService.linkAccount`.
   */
  async link({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const { phone } = await request.validateUsing(linkValidator)
    return response.ok(
      await new EmployeeManagementService().linkAccount(
        user.id,
        params.businessId,
        params.id,
        phone
      )
    )
  }

  async unlink({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new EmployeeManagementService().unlinkAccount(user.id, params.businessId, params.id)
    )
  }

  async destroy({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    await new EmployeeManagementService().remove(user.id, params.businessId, params.id)
    return response.noContent()
  }
}
