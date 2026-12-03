import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import EmployeeInviteService from '#services/owner/employee_invite_service'

const createInviteValidator = vine.compile(
  vine.object({
    phone: vine.string().trim().optional(),
    expiresInHours: vine.number().min(1).max(168).optional(),
  })
)

export default class EmployeeInvitesController {
  /** Owner: create invite for an employee. */
  async store({ auth, params, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const payload = await request.validateUsing(createInviteValidator)
    return response.created(
      await new EmployeeInviteService().createInvite(
        user.id,
        params.businessId,
        params.employeeId,
        payload
      )
    )
  }

  /** Owner: list invites for an employee. */
  async index({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new EmployeeInviteService().listForEmployee(
        user.id,
        params.businessId,
        params.employeeId
      )
    )
  }

  /** Owner: revoke an open invite. */
  async destroy({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(
      await new EmployeeInviteService().revokeInvite(user.id, params.businessId, params.id)
    )
  }

  /** Authenticated invitee: pending invites for my phone. */
  async mine({ auth, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new EmployeeInviteService().listMine(user))
  }

  /** Authenticated invitee: accept a one-time invite token. */
  async accept({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new EmployeeInviteService().accept(user, params.token))
  }
}
