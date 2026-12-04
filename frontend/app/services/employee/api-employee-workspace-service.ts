import type { EntityId } from '~/types/common'
import type {
  EmployeeBookingItem,
  EmployeeBookingsFilter,
  EmployeeBookingsPage,
  EmployeeDashboard,
  EmployeeWorkspaceScheduleView,
  MyEmployeeInvite
} from '~/types/employee-workspace'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { EmployeeWorkspaceService } from './employee-workspace-service'

export class ApiEmployeeWorkspaceService implements EmployeeWorkspaceService {
  constructor(private readonly http: ApiHttpClient) {}

  getDashboard(employeeId?: EntityId): Promise<EmployeeDashboard> {
    return this.http.request<EmployeeDashboard>('/employee/dashboard', {
      query: employeeId ? { employeeId } : undefined
    })
  }

  getSchedule(employeeId?: EntityId): Promise<EmployeeWorkspaceScheduleView> {
    return this.http.request<EmployeeWorkspaceScheduleView>('/employee/schedule', {
      query: employeeId ? { employeeId } : undefined
    })
  }

  listBookings(filter: EmployeeBookingsFilter = {}): Promise<EmployeeBookingsPage> {
    return this.http.request<EmployeeBookingsPage>('/employee/bookings', {
      query: {
        ...(filter.employeeId ? { employeeId: filter.employeeId } : {}),
        ...(filter.scope ? { scope: filter.scope } : {}),
        ...(filter.status ? { status: filter.status } : {}),
        ...(filter.date ? { date: filter.date } : {}),
        ...(filter.q ? { q: filter.q } : {}),
        ...(filter.page ? { page: filter.page } : {}),
        ...(filter.perPage ? { perPage: filter.perPage } : {})
      }
    })
  }

  confirmBooking(bookingId: EntityId): Promise<EmployeeBookingItem> {
    return this.http.request<EmployeeBookingItem>(`/employee/bookings/${bookingId}/confirm`, {
      method: 'POST'
    })
  }

  completeBooking(bookingId: EntityId): Promise<EmployeeBookingItem> {
    return this.http.request<EmployeeBookingItem>(`/employee/bookings/${bookingId}/complete`, {
      method: 'POST'
    })
  }

  markNoShowBooking(bookingId: EntityId): Promise<EmployeeBookingItem> {
    return this.http.request<EmployeeBookingItem>(`/employee/bookings/${bookingId}/no-show`, {
      method: 'POST'
    })
  }

  listMyInvites(): Promise<MyEmployeeInvite[]> {
    return this.http.request<MyEmployeeInvite[]>('/employee-invites/mine')
  }

  acceptInvite(token: string): Promise<{ businessId: EntityId; employeeId: EntityId; linked: boolean }> {
    return this.http.request<{ businessId: EntityId; employeeId: EntityId; linked: boolean }>(
      `/employee-invites/${encodeURIComponent(token)}/accept`,
      { method: 'POST' }
    )
  }
}
