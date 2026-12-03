import type { EntityId } from '~/types/common'
import type { AdminRole } from '~/types/user'
import type { BusinessPaymentMode, BusinessStatus } from '~/types/business'
import type { BookingStatus } from '~/types/booking'
import type { EmployeeStatus } from '~/types/employee'
import type { ServiceStatus } from '~/types/service'
import type {
  AdminAuditItem,
  AdminBookingDetail,
  AdminBookingItem,
  AdminBusinessDetail,
  AdminBusinessItem,
  AdminBusinessScheduleView,
  AdminCategoryItem,
  AdminEmployeeDetail,
  AdminEmployeeItem,
  AdminOverview,
  AdminPaginated,
  AdminPaymentItem,
  AdminPaymentOpsDetail,
  AdminPaymentStatus,
  AdminProfessionItem,
  AdminServiceItem,
  AdminUserActivityItem,
  AdminUserDetail,
  AdminUserItem,
  AdminUserStatus,
  ServicePaymentMode
} from '~/types/admin'

export interface AdminService {
  getOverview: () => Promise<AdminOverview>

  // Users
  listUsers: (query?: {
    page?: number
    perPage?: number
    q?: string
    status?: AdminUserStatus
    adminRole?: AdminRole | 'none'
    sortBy?: 'createdAt' | 'registrationSeq' | 'lastLoginAt' | 'phone'
    sortOrder?: 'asc' | 'desc'
  }) => Promise<AdminPaginated<AdminUserItem>>
  getUser: (id: EntityId) => Promise<AdminUserDetail>
  updateUser: (
    id: EntityId,
    input: {
      firstName?: string | null
      lastName?: string | null
      email?: string | null
      marketingOptIn?: boolean
      adminRole?: AdminRole | null
    }
  ) => Promise<AdminUserItem>
  setUserStatus: (id: EntityId, status: AdminUserStatus, reason?: string) => Promise<AdminUserDetail>
  deleteUser: (id: EntityId) => Promise<{ deleted: true; id: EntityId }>
  listUserActivity: (
    id: EntityId,
    query?: { page?: number; perPage?: number; eventType?: string }
  ) => Promise<AdminPaginated<AdminUserActivityItem>>
  listUserBookings: (
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ) => Promise<AdminPaginated<Record<string, unknown>>>
  listUserPayments: (
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ) => Promise<AdminPaginated<Record<string, unknown>>>

  // Businesses
  listBusinesses: (query?: {
    page?: number
    perPage?: number
    q?: string
    status?: BusinessStatus
    categoryId?: string
    city?: string
    isVerified?: boolean
    sortBy?: 'createdAt' | 'name' | 'ratingAverage'
    sortOrder?: 'asc' | 'desc'
  }) => Promise<AdminPaginated<AdminBusinessItem>>
  createBusiness: (input: {
    ownerUserId: string
    name: string
    categoryId: string
    description?: string
    city?: string
    district?: string
    phone?: string | null
    status?: BusinessStatus
    paymentMode?: BusinessPaymentMode
    concurrentCapacity?: number
  }) => Promise<AdminBusinessDetail>
  getBusiness: (id: EntityId) => Promise<AdminBusinessDetail>
  updateBusiness: (
    id: EntityId,
    input: {
      name?: string
      categoryId?: string
      description?: string
      city?: string
      district?: string
      phone?: string | null
      isVerified?: boolean
      isFeatured?: boolean
      isPopular?: boolean
      paymentMode?: BusinessPaymentMode
      concurrentCapacity?: number
    }
  ) => Promise<AdminBusinessDetail>
  setBusinessStatus: (
    id: EntityId,
    status: BusinessStatus,
    note?: string
  ) => Promise<AdminBusinessDetail>
  deleteBusiness: (id: EntityId) => Promise<{ deleted: true; id: EntityId }>
  listBusinessEmployees: (
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ) => Promise<AdminPaginated<AdminEmployeeItem>>
  listBusinessServices: (
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ) => Promise<AdminPaginated<AdminServiceItem>>
  getBusinessSchedules: (id: EntityId) => Promise<AdminBusinessScheduleView>
  listBusinessBookings: (
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ) => Promise<AdminPaginated<Record<string, unknown>>>
  listBusinessActivity: (
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ) => Promise<AdminPaginated<AdminAuditItem>>

  // Employees
  listEmployees: (query?: {
    page?: number
    perPage?: number
    q?: string
    businessId?: string
    status?: EmployeeStatus
    linked?: boolean
  }) => Promise<AdminPaginated<AdminEmployeeItem>>
  createEmployee: (input: {
    businessId: string
    firstName: string
    lastName: string
    title?: string | null
    phone?: string | null
    status?: EmployeeStatus
  }) => Promise<AdminEmployeeDetail>
  getEmployee: (id: EntityId) => Promise<AdminEmployeeDetail>
  updateEmployee: (
    id: EntityId,
    input: {
      businessId?: string
      firstName?: string
      lastName?: string
      title?: string | null
      phone?: string | null
      status?: EmployeeStatus
    }
  ) => Promise<AdminEmployeeDetail>
  setEmployeeStatus: (id: EntityId, status: EmployeeStatus) => Promise<AdminEmployeeDetail>
  assignEmployeeServices: (id: EntityId, serviceIds: EntityId[]) => Promise<AdminEmployeeDetail>
  listEmployeeBookings: (
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ) => Promise<AdminPaginated<Record<string, unknown>>>

  // Categories & Professions
  listCategories: (query?: {
    page?: number
    perPage?: number
    q?: string
    isActive?: boolean
    parentId?: string
  }) => Promise<AdminPaginated<AdminCategoryItem>>
  createCategory: (input: {
    name: string
    slug: string
    icon?: string
    sortOrder?: number
    parentId?: string | null
    isActive?: boolean
    imageUrl?: string | null
  }) => Promise<AdminCategoryItem>
  updateCategory: (
    id: EntityId,
    input: {
      name?: string
      slug?: string
      icon?: string
      sortOrder?: number
      parentId?: string | null
      isActive?: boolean
      imageUrl?: string | null
    }
  ) => Promise<AdminCategoryItem>
  deleteCategory: (id: EntityId) => Promise<{ deleted: true; id: EntityId }>

  listProfessions: (query?: {
    page?: number
    perPage?: number
    q?: string
    isActive?: boolean
    categoryId?: string
  }) => Promise<AdminPaginated<AdminProfessionItem>>
  createProfession: (input: {
    name: string
    slug: string
    description?: string
    isActive?: boolean
    sortOrder?: number
    categoryIds?: string[]
  }) => Promise<AdminProfessionItem>
  updateProfession: (
    id: EntityId,
    input: {
      name?: string
      slug?: string
      description?: string
      isActive?: boolean
      sortOrder?: number
      categoryIds?: string[]
    }
  ) => Promise<AdminProfessionItem>
  deleteProfession: (id: EntityId) => Promise<{ deleted: true; id: EntityId }>

  // Bookings & Services
  listBookings: (query?: {
    page?: number
    perPage?: number
    q?: string
    status?: BookingStatus
    paymentStatus?: string
    businessId?: string
    conflictsOnly?: boolean
    dateFrom?: string
    dateTo?: string
  }) => Promise<AdminPaginated<AdminBookingItem>>
  getBooking: (id: EntityId) => Promise<AdminBookingDetail>
  cancelBooking: (id: EntityId, reason?: string) => Promise<AdminBookingDetail>
  rescheduleBooking: (id: EntityId, start: string, end: string) => Promise<AdminBookingDetail>

  listServices: (query?: {
    page?: number
    perPage?: number
    q?: string
    businessId?: string
    status?: ServiceStatus
    paymentMode?: ServicePaymentMode
  }) => Promise<AdminPaginated<AdminServiceItem>>
  updateService: (
    id: EntityId,
    input: {
      name?: string
      durationMinutes?: number
      price?: number
      status?: ServiceStatus
      paymentMode?: ServicePaymentMode
    }
  ) => Promise<AdminServiceItem>

  // Payments & Audit
  listPayments: (query?: {
    page?: number
    perPage?: number
    q?: string
    status?: AdminPaymentStatus
    userId?: string
    businessId?: string
    dateFrom?: string
    dateTo?: string
  }) => Promise<AdminPaginated<AdminPaymentItem>>
  getPayment: (id: EntityId) => Promise<AdminPaymentOpsDetail>
  attemptRefund: (id: EntityId, note?: string) => Promise<AdminPaymentOpsDetail>
  addPaymentNote: (id: EntityId, note: string) => Promise<AdminPaymentOpsDetail>

  listAudit: (query?: {
    page?: number
    perPage?: number
    q?: string
    actorUserId?: string
    action?: string
    targetType?: string
    targetId?: string
    dateFrom?: string
    dateTo?: string
  }) => Promise<AdminPaginated<AdminAuditItem>>
}
