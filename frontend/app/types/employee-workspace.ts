import type { AvailabilityDay, ScheduleSummary } from '~/types/availability'
import type { Booking, BookingStatus } from '~/types/booking'
import type { EntityId, ISODateTime } from '~/types/common'

export interface EmployeeEmploymentSummary {
  employeeId: EntityId
  businessId: EntityId
  businessName: string
  businessCity: string
  businessDistrict: string
  businessLogoUrl: string | null
  firstName: string
  lastName: string
  fullName: string
  title: string | null
  status: 'active' | 'inactive'
  timezone: string
}

export interface EmployeeBookingItem {
  id: EntityId
  businessId: EntityId
  businessName: string
  serviceId: EntityId
  serviceName: string
  employeeId: EntityId
  customerId: EntityId
  customerName: string
  start: ISODateTime
  end: ISODateTime
  status: BookingStatus
  paymentStatus: NonNullable<Booking['paymentStatus']>
  price: number
  notes: string | null
  cancelledBy: string | null
  cancelReason: string | null
}

export interface EmployeeDashboard {
  employments: EmployeeEmploymentSummary[]
  currentEmployment: EmployeeEmploymentSummary | null
  metrics: {
    todayCount: number
    upcomingCount: number
    pendingCount: number
    completedCount: number
  }
  today: EmployeeBookingItem[]
  next: EmployeeBookingItem | null
  generatedAt: ISODateTime
}

export interface EmployeeAssignedService {
  id: EntityId
  name: string
  durationMinutes: number
  price: number
  status: 'active' | 'inactive'
}

export interface EmployeeWorkspaceScheduleView {
  employments: EmployeeEmploymentSummary[]
  currentEmployment: EmployeeEmploymentSummary | null
  schedule: {
    source: 'business-default' | 'custom'
    timezone: string
    days: AvailabilityDay[]
    summary: ScheduleSummary
  } | null
  services: EmployeeAssignedService[]
}

export type EmployeeBookingScope = 'today' | 'upcoming' | 'past' | 'all'

export interface EmployeeBookingsFilter {
  employeeId?: EntityId
  scope?: EmployeeBookingScope
  status?: BookingStatus
  date?: string
  q?: string
  page?: number
  perPage?: number
}

export interface EmployeeBookingsPage {
  items: EmployeeBookingItem[]
  meta: {
    total: number
    page: number
    perPage: number
    lastPage: number
  }
}

export interface MyEmployeeInvite {
  id: EntityId
  token: string
  businessId: EntityId
  businessName: string
  employeeId: EntityId
  employeeName: string
  expiresAt: ISODateTime
}

export interface OwnerEmployeeInvite {
  id: EntityId
  token?: string
  businessId?: EntityId
  employeeId?: EntityId
  phone: string
  expiresAt: ISODateTime
  acceptedAt?: ISODateTime | null
  revokedAt?: ISODateTime | null
  status: 'pending' | 'accepted' | 'revoked' | 'expired'
  createdAt: ISODateTime
}
