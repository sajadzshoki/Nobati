import type { EntityId } from '~/types/common'
import type { AdminRole } from '~/types/user'
import type { BusinessPaymentMode, BusinessStatus } from '~/types/business'
import type { BookingStatus } from '~/types/booking'
import type { EmployeeStatus } from '~/types/employee'
import type { ServiceStatus } from '~/types/service'
import type {
  AdminAuditItem,
  AdminBannerItem,
  AdminBookingDetail,
  AdminBookingItem,
  AdminBusinessDetail,
  AdminBusinessItem,
  AdminBusinessScheduleView,
  AdminCampaignItem,
  AdminCategoryItem,
  AdminDiscountItem,
  AdminEmployeeDetail,
  AdminEmployeeItem,
  AdminOverview,
  AdminPackageItem,
  AdminPaginated,
  AdminPaymentItem,
  AdminPaymentOpsDetail,
  AdminPaymentStatus,
  AdminPlatformSettingItem,
  AdminProfessionItem,
  AdminReviewItem,
  AdminSegmentPreview,
  AdminSegmentRuleSpec,
  AdminServiceItem,
  AdminSupportTicketItem,
  AdminUserActivityItem,
  AdminUserDetail,
  AdminUserItem,
  AdminUserStatus,
  CampaignChannel,
  CampaignRewardType,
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
  grantAdminByPhone: (input: {
    phone: string
    adminRole: AdminRole | null
    firstName?: string | null
    lastName?: string | null
  }) => Promise<AdminUserItem>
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

  // Wave 6 (M4): Segmentation, Campaigns, Packages, Discounts
  previewSegment: (ruleSpec: AdminSegmentRuleSpec, sampleLimit?: number) => Promise<AdminSegmentPreview>
  listCampaigns: (query?: { page?: number; perPage?: number; status?: string }) => Promise<AdminPaginated<AdminCampaignItem>>
  createCampaign: (input: {
    name: string
    description?: string
    channel?: CampaignChannel
    ruleSpec: AdminSegmentRuleSpec
    rewardType?: CampaignRewardType
    rewardPackageId?: string | null
    rewardDiscountId?: string | null
    messageTitle: string
    messageBody: string
  }) => Promise<AdminCampaignItem>
  dryRunCampaign: (id: EntityId) => Promise<{ campaign: AdminCampaignItem; preview: AdminSegmentPreview }>
  executeCampaign: (id: EntityId) => Promise<{ campaign: AdminCampaignItem; sentCount: number }>

  listPackages: (query?: { page?: number; perPage?: number; q?: string }) => Promise<AdminPaginated<AdminPackageItem>>
  createPackage: (input: {
    name: string
    description?: string
    priceToman?: number
    isFreeGrant?: boolean
    validDays?: number
    includedCredits?: number
    isActive?: boolean
  }) => Promise<AdminPackageItem>
  deletePackage: (id: EntityId) => Promise<{ deleted: true; id: EntityId }>
  grantPackage: (id: EntityId, userId: EntityId) => Promise<{ id: EntityId }>

  listDiscounts: (query?: { page?: number; perPage?: number; q?: string }) => Promise<AdminPaginated<AdminDiscountItem>>
  createDiscount: (input: {
    code: string
    title: string
    type: 'percent' | 'fixed_toman'
    value: number
    maxDiscountToman?: number | null
    minOrderToman?: number
    usageLimitTotal?: number | null
    usageLimitPerUser?: number
    scopeType?: 'global' | 'category' | 'business' | 'service'
    scopeId?: string | null
    isActive?: boolean
  }) => Promise<AdminDiscountItem>
  updateDiscount: (id: EntityId, input: { isActive?: boolean; title?: string }) => Promise<AdminDiscountItem>
  deleteDiscount: (id: EntityId) => Promise<{ deleted: true; id: EntityId }>

  // Wave 6 (M4): Broadcast, Reviews, Support, Banners, Settings
  broadcastNotification: (input: { title: string; body: string; actionUrl?: string | null }) => Promise<{ sentCount: number }>
  listReviews: (query?: { page?: number; perPage?: number; status?: string }) => Promise<AdminPaginated<AdminReviewItem>>
  moderateReview: (id: EntityId, decision: 'approved' | 'rejected') => Promise<AdminReviewItem>
  listSupportTickets: (query?: { page?: number; perPage?: number; status?: string; q?: string }) => Promise<AdminPaginated<AdminSupportTicketItem>>
  replySupportTicket: (id: EntityId, input: { status: 'open' | 'in_progress' | 'resolved' | 'closed'; adminReply?: string }) => Promise<AdminSupportTicketItem>
  listBanners: () => Promise<AdminBannerItem[]>
  createBanner: (input: {
    title?: string | null
    subtitle?: string | null
    image?: string
    imageUrl?: string | null
    link?: string | null
    linkUrl?: string | null
    placement?: 'home_top' | 'home_mid' | 'search'
    order?: number | null
    sortOrder?: number | null
    active?: boolean
    isActive?: boolean
  }) => Promise<AdminBannerItem>
  updateBanner: (id: EntityId, input: {
    active?: boolean
    isActive?: boolean
    title?: string | null
    subtitle?: string | null
    image?: string
    imageUrl?: string | null
    link?: string | null
    linkUrl?: string | null
    order?: number | null
    sortOrder?: number | null
  }) => Promise<AdminBannerItem>
  deleteBanner: (id: EntityId) => Promise<{ deleted: true; id: EntityId }>
  listSettings: () => Promise<AdminPlatformSettingItem[]>
  upsertSetting: (input: { key: string; value: unknown; description?: string | null }) => Promise<AdminPlatformSettingItem>

  // Wave 8 (M6): Reports & CSV Export
  getReportsSummary: () => Promise<AdminReportsSummary>
  exportReportsCsv: (dataset: 'bookings' | 'payments', limit?: number) => Promise<string>
}
