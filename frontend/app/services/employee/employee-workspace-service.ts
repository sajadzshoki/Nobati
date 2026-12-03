import type { EntityId } from '~/types/common'
import type {
  EmployeeBookingItem,
  EmployeeBookingsFilter,
  EmployeeBookingsPage,
  EmployeeDashboard,
  EmployeeWorkspaceScheduleView,
  MyEmployeeInvite
} from '~/types/employee-workspace'

export interface EmployeeWorkspaceService {
  getDashboard: (employeeId?: EntityId) => Promise<EmployeeDashboard>
  getSchedule: (employeeId?: EntityId) => Promise<EmployeeWorkspaceScheduleView>
  listBookings: (filter?: EmployeeBookingsFilter) => Promise<EmployeeBookingsPage>
  confirmBooking: (bookingId: EntityId) => Promise<EmployeeBookingItem>
  completeBooking: (bookingId: EntityId) => Promise<EmployeeBookingItem>
  markNoShowBooking: (bookingId: EntityId) => Promise<EmployeeBookingItem>
  listMyInvites: () => Promise<MyEmployeeInvite[]>
  acceptInvite: (token: string) => Promise<{ businessId: EntityId; employeeId: EntityId; linked: boolean }>
}
