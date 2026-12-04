import type { EntityId, ISODateTime } from '~/types/common'
import type { AdminRole } from '~/types/user'
import type { BusinessPaymentMode, BusinessStatus } from '~/types/business'
import type { BookingStatus } from '~/types/booking'
import type { EmployeeStatus } from '~/types/employee'
import type { ServiceStatus } from '~/types/service'
import type { AvailabilityDay, ScheduleSummary } from '~/types/availability'

export type ServicePaymentMode = 'online_zarinpal' | 'at_venue' | 'inherit'

export interface AdminPaginationMeta {
  total: number
  page: number
  perPage: number
  lastPage: number
}

export interface AdminPaginated<T> {
  items: T[]
  meta: AdminPaginationMeta
}

export interface AdminOverview {
  kpis: {
    usersTotal: number
    usersActive: number
    businessesTotal: number
    businessesActive: number
    businessesPending: number
    employeesTotal: number
    bookingsTotal: number
    bookingsPending: number
    paymentsPaid: number
    paymentsNeedsRefund: number
  }
  pendingBusinesses: AdminBusinessItem[]
  needsRefundPayments: AdminPaymentOpsDetail[]
}

export type AdminUserStatus = 'active' | 'inactive' | 'suspended'

export interface AdminUserItem {
  id: EntityId
  registrationSeq: number
  phone: string
  email: string | null
  firstName: string
  lastName: string
  fullName: string
  avatarUrl: string | null
  status: AdminUserStatus
  statusReason: string | null
  suspendedAt: ISODateTime | null
  lastLoginAt: ISODateTime | null
  marketingOptIn: boolean
  marketingConsentAt: ISODateTime | null
  isSystemAdmin: boolean
  adminRole: AdminRole | null
  createdAt: ISODateTime
  deletedAt: ISODateTime | null
}

export interface AdminUserDetail extends AdminUserItem {
  stats: {
    bookingCount: number
    paymentCount: number
    ownedBusinessCount: number
    employeeProfileCount: number
  }
}

export interface AdminUserActivityItem {
  id: EntityId
  userId: EntityId | null
  sessionId: string | null
  eventType: string
  entityType: string | null
  entityId: string | null
  metadata: Record<string, unknown>
  platform: string
  appVersion: string | null
  ipAddress: string | null
  createdAt: ISODateTime
}

export interface AdminBusinessItem {
  id: EntityId
  slug: string
  name: string
  categoryId: EntityId
  categoryName?: string | null
  description: string
  phone: string | null
  address: {
    city: string
    district: string
    street?: string | null
  }
  status: BusinessStatus
  isVerified: boolean
  isFeatured?: boolean
  isPopular?: boolean
  ownerUserId?: EntityId
  ownerName?: string | null
  ownerPhone?: string | null
  timezone: string
  concurrentCapacity: number
  paymentMode: BusinessPaymentMode
  cancelMinMinutesBeforeStart: number | null
  createdAt: ISODateTime
}

export interface AdminBusinessDetail extends AdminBusinessItem {
  stats: {
    employeeCount: number
    serviceCount: number
    bookingCount: number
    liveBookingCount: number
  }
}

export interface AdminBusinessScheduleView {
  businessId: EntityId
  timezone: string
  businessSummary: ScheduleSummary
  businessDays: AvailabilityDay[]
  employees: Array<{
    employeeId: EntityId
    displayName: string
    source: 'business-default' | 'custom'
    summary: ScheduleSummary
  }>
}

export interface AdminEmployeeItem {
  id: EntityId
  businessId: EntityId
  businessName: string
  userId: EntityId | null
  firstName: string
  lastName: string
  displayName: string
  title: string | null
  phone: string | null
  status: EmployeeStatus
  serviceCount?: number
  createdAt: ISODateTime
}

export interface AdminEmployeeDetail extends AdminEmployeeItem {
  linkedUserPhone: string | null
  avatarUrl: string | null
  serviceIds: EntityId[]
  services: Array<{
    id: EntityId
    name: string
    durationMinutes: number
    price: number
    status: ServiceStatus
  }>
  bookingCount: number
  updatedAt: ISODateTime | null
}

export interface AdminCategoryItem {
  id: EntityId
  slug: string
  name: string
  icon: string
  sortOrder: number
  parentId: EntityId | null
  parentName?: string | null
  isActive: boolean
  imageUrl: string | null
  businessCount: number
  childrenCount: number
  professionIds: EntityId[]
  createdAt?: ISODateTime
}

export interface AdminProfessionItem {
  id: EntityId
  slug: string
  name: string
  description: string
  isActive: boolean
  sortOrder: number
  categoryIds: EntityId[]
  categoryNames?: string[]
  createdAt?: ISODateTime
}

export interface AdminBookingItem {
  id: EntityId
  customerId: EntityId
  customerName: string
  customerPhone: string | null
  businessId: EntityId
  businessName: string
  serviceId: EntityId
  serviceName: string
  employeeId: EntityId | null
  employeeName: string | null
  resourceKey: string
  start: ISODateTime
  end: ISODateTime
  status: BookingStatus
  paymentStatus: string
  price: number
  notes: string | null
  cancelledBy: string | null
  cancelReason: string | null
  hasConflict: boolean
  createdAt: ISODateTime
}

export interface AdminBookingDetail extends AdminBookingItem {
  conflictingBookingIds: EntityId[]
  events: Array<{
    id: EntityId
    eventType: string
    actorUserId: EntityId | null
    payload: Record<string, unknown>
    createdAt: ISODateTime
  }>
  payments: Array<{
    id: EntityId
    amount: number
    status: string
    refId: string | null
    paidAt: ISODateTime | null
    createdAt: ISODateTime
  }>
}

export interface AdminServiceItem {
  id: EntityId
  businessId: EntityId
  businessName: string
  name: string
  description: string
  durationMinutes: number
  price: number
  status: ServiceStatus
  paymentMode: ServicePaymentMode
  employeeCount?: number
  createdAt: ISODateTime
}

export type AdminPaymentStatus =
  | 'initiated'
  | 'redirecting'
  | 'paid'
  | 'needs_refund'
  | 'failed'
  | 'expired'
  | 'cancelled'
  | 'refunded'

export interface AdminPaymentItem {
  id: EntityId
  bookingId: EntityId
  userId: EntityId
  userName: string
  userPhone: string | null
  businessId: EntityId | null
  businessName: string | null
  serviceName: string | null
  amount: number
  status: AdminPaymentStatus
  refId: string | null
  paidAt: ISODateTime | null
  createdAt: ISODateTime
}

export interface AdminPaymentOpsDetail {
  id: EntityId
  bookingId: EntityId
  userId: EntityId
  amount: number
  status: AdminPaymentStatus
  authority: string
  refId: string | null
  paidAt: ISODateTime | null
  metadata: Record<string, unknown> | null
  actions: Array<{
    id: EntityId
    actionType: string
    note: string | null
    gatewayPayload: Record<string, unknown> | null
    actorUserId: EntityId
    createdAt: ISODateTime
  }>
}

export interface AdminAuditItem {
  id: EntityId
  actorUserId: EntityId
  action: string
  targetType: string
  targetId: string
  payload: Record<string, unknown>
  beforeState: Record<string, unknown> | null
  afterState: Record<string, unknown> | null
  actorIp: string | null
  userAgent: string | null
  requestId: string | null
  createdAt: ISODateTime
}

export interface AdminSegmentRuleSpec {
  minRegistrationSeq?: number
  maxRegistrationSeq?: number
  registeredFrom?: string
  registeredTo?: string
  bookingStatus?: 'never_booked' | 'has_completed' | 'any'
  minCompletedBookings?: number
  marketingOptInOnly?: boolean
  inactiveDays?: number
}

export interface AdminSegmentPreview {
  count: number
  sampleUsers: Array<{
    id: EntityId
    phone: string
    firstName: string
    lastName: string
    registrationSeq: number | null
    createdAt: ISODateTime
  }>
}

export type CampaignStatus = 'draft' | 'scheduled' | 'active' | 'paused' | 'completed'
export type CampaignChannel = 'in_app' | 'sms' | 'both'
export type CampaignRewardType = 'none' | 'package' | 'discount'

export interface AdminCampaignItem {
  id: EntityId
  name: string
  description: string
  status: CampaignStatus
  channel: CampaignChannel
  ruleSpec: AdminSegmentRuleSpec
  rewardType: CampaignRewardType
  rewardPackageId: EntityId | null
  rewardDiscountId: EntityId | null
  messageTitle: string
  messageBody: string
  dryRunCount: number | null
  dryRunAt: ISODateTime | null
  approvedAt: ISODateTime | null
  executedCount: number
  lastExecutedAt: ISODateTime | null
  createdAt: ISODateTime
}

export interface AdminPackageItem {
  id: EntityId
  name: string
  description: string
  priceToman: number
  isFreeGrant: boolean
  validDays: number
  includedCredits: number
  scopeCategoryId: EntityId | null
  scopeBusinessId: EntityId | null
  isActive: boolean
  createdAt: ISODateTime
}

export interface AdminDiscountItem {
  id: EntityId
  code: string
  title: string
  type: 'percent' | 'fixed_toman'
  value: number
  maxDiscountToman: number | null
  minOrderToman: number
  usageLimitTotal: number | null
  usageLimitPerUser: number
  usedCount: number
  scopeType: 'global' | 'category' | 'business' | 'service'
  scopeId: EntityId | null
  startsAt: ISODateTime | null
  endsAt: ISODateTime | null
  isActive: boolean
  createdAt: ISODateTime
}

export interface AdminReviewItem {
  id: EntityId
  businessId: EntityId
  businessName: string
  userId: EntityId
  authorName: string
  rating: number
  comment: string
  status: 'pending' | 'approved' | 'rejected'
  moderatedAt: ISODateTime | null
  createdAt: ISODateTime
}

export interface AdminSupportTicketItem {
  id: EntityId
  userId: EntityId
  userName: string
  userPhone: string | null
  subject: string
  category: 'booking' | 'payment' | 'account' | 'business' | 'other'
  message: string
  status: 'open' | 'in_progress' | 'resolved' | 'closed'
  adminReply: string | null
  repliedAt: ISODateTime | null
  createdAt: ISODateTime
}

export interface AdminBannerItem {
  id: EntityId
  title?: string | null
  subtitle: string | null
  image?: string
  imageUrl: string | null
  link?: string | null
  linkUrl: string | null
  placement: 'home_top' | 'home_mid' | 'search'
  order?: number | null
  sortOrder: number | null
  active?: boolean
  isActive: boolean
  createdAt: ISODateTime
}

export interface AdminPlatformSettingItem {
  key: string
  value: unknown
  description: string | null
  updatedByUserId: EntityId | null
  updatedAt: ISODateTime
}

export interface AdminReportsSummary {
  usersCount: number
  activeBusinessesCount: number
  totalBookingsCount: number
  confirmedBookingsCount: number
  cancelledBookingsCount: number
  verifiedRevenueToman: number
  discountsRedeemedCount: number
  activeCampaignsCount: number
  openSupportTicketsCount: number
  generatedAt: ISODateTime
}

