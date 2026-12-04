import type { HttpContext } from '@adonisjs/core/http'
import vine from '@vinejs/vine'
import EmployeeWorkspaceService from '#services/employee/employee_workspace_service'
import { MAX_PER_PAGE } from '#utils/pagination'

const listBookingsQueryValidator = vine.compile(
  vine.object({
    employeeId: vine.string().trim().maxLength(64).optional(),
    scope: vine.enum(['today', 'upcoming', 'past', 'all'] as const).optional(),
    status: vine
      .enum(['pending', 'confirmed', 'completed', 'cancelled', 'no_show'] as const)
      .optional(),
    date: vine.string().trim().maxLength(20).optional(),
    q: vine.string().trim().maxLength(120).optional(),
    page: vine.number().min(1).optional(),
    perPage: vine.number().min(1).max(MAX_PER_PAGE).optional(),
  })
)

export default class EmployeeWorkspaceController {
  async dashboard({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const employeeId = request.input('employeeId') as string | undefined
    return response.ok(await new EmployeeWorkspaceService().getDashboard(user.id, employeeId))
  }

  async schedule({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const employeeId = request.input('employeeId') as string | undefined
    return response.ok(await new EmployeeWorkspaceService().getSchedule(user.id, employeeId))
  }

  async bookings({ auth, request, response }: HttpContext) {
    const user = auth.getUserOrFail()
    const query = await request.validateUsing(listBookingsQueryValidator)
    return response.ok(await new EmployeeWorkspaceService().listBookings(user.id, query))
  }

  async confirmBooking({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new EmployeeWorkspaceService().confirmBooking(user.id, params.id))
  }

  async completeBooking({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new EmployeeWorkspaceService().completeBooking(user.id, params.id))
  }

  async noShowBooking({ auth, params, response }: HttpContext) {
    const user = auth.getUserOrFail()
    return response.ok(await new EmployeeWorkspaceService().markNoShowBooking(user.id, params.id))
  }
}
