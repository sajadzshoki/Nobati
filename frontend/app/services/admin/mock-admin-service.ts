import type { EntityId } from '~/types/common'
import type { Banner } from '~/types/banner'
import {
  createMockBanner,
  deleteMockBanner,
  listMockBanners,
  updateMockBanner
} from '~/services/mocks/banner-state'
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
  AdminPlatformSettingItem,
  AdminProfessionItem,
  AdminReviewItem,
  AdminSegmentPreview,
  AdminServiceItem,
  AdminSupportTicketItem,
  AdminUserActivityItem,
  AdminUserDetail,
  AdminUserItem,
  AdminUserStatus
} from '~/types/admin'
import type { BusinessStatus } from '~/types/business'
import type { EmployeeStatus } from '~/types/employee'
import type { AuthService } from '~/services/auth/auth-service'
import type { AdminService } from './admin-service'
import { DEV_USERS, setMockAdminRole } from '~/services/mocks/users'
import { isValidIranianMobile, normalizeDigits } from '~/utils/digits'
import {
  MOCK_BUSINESSES,
  MOCK_CATEGORIES,
  MOCK_EMPLOYEES,
  MOCK_SERVICES,
  MOCK_SCHEDULES
} from '~/services/mocks/businesses'
import { allMockBookings } from '~/services/mocks/bookings'
import { buildScheduleSummary } from '~/utils/schedule-summary'
import { MOCK_CUSTOMERS, mockCustomerName } from '~/services/mocks/customers'
import type { UserCapability } from '~/types/user'

function paginate<T>(items: T[], page = 1, perPage = 25): AdminPaginated<T> {
  const safePage = Math.max(1, Number(page) || 1)
  const safePerPage = Math.min(100, Math.max(1, Number(perPage) || 25))
  const total = items.length
  const lastPage = Math.max(1, Math.ceil(total / safePerPage))
  const start = (safePage - 1) * safePerPage
  return {
    items: items.slice(start, start + safePerPage),
    meta: { total, page: safePage, perPage: safePerPage, lastPage }
  }
}

export class MockAdminService implements AdminService {
  private users: AdminUserItem[]
  private businesses: AdminBusinessItem[]
  private employees: AdminEmployeeItem[]
  private categories: AdminCategoryItem[]
  private professions: AdminProfessionItem[]
  private services: AdminServiceItem[]
  private bookings: AdminBookingItem[]
  private payments: AdminPaymentItem[]
  private audit: AdminAuditItem[] = []

  constructor(private readonly auth: AuthService) {
    const devUsers: AdminUserItem[] = Object.values(DEV_USERS).map((u, idx) => {
      const adminCap = u.capabilities.find(
        (c): c is Extract<UserCapability, { kind: 'admin' }> => c.kind === 'admin'
      )
      return {
        id: u.id,
        registrationSeq: idx + 1,
        phone: u.phone,
        email: null,
        firstName: u.firstName,
        lastName: u.lastName,
        fullName: `${u.firstName} ${u.lastName}`.trim(),
        avatarUrl: u.avatarUrl ?? null,
        status: 'active' as AdminUserStatus,
        statusReason: null,
        suspendedAt: null,
        lastLoginAt: new Date().toISOString(),
        marketingOptIn: idx % 2 === 0,
        marketingConsentAt: null,
        isSystemAdmin: Boolean(adminCap),
        adminRole: adminCap?.role ?? null,
        createdAt: u.createdAt,
        deletedAt: null
      }
    })
    const custUsers: AdminUserItem[] = Object.entries(MOCK_CUSTOMERS).map(([id, c], idx) => ({
      id,
      registrationSeq: devUsers.length + idx + 1,
      phone: `0912000010${idx}`,
      email: null,
      firstName: c.firstName,
      lastName: c.lastName,
      fullName: `${c.firstName} ${c.lastName}`,
      avatarUrl: null,
      status: 'active',
      statusReason: null,
      suspendedAt: null,
      lastLoginAt: null,
      marketingOptIn: false,
      marketingConsentAt: null,
      isSystemAdmin: false,
      adminRole: null,
      createdAt: '2026-01-15T10:00:00.000Z',
      deletedAt: null
    }))
    this.users = [...devUsers, ...custUsers]

    const catMap = new Map(MOCK_CATEGORIES.map((c) => [c.id, c.name]))
    this.businesses = MOCK_BUSINESSES.map((b) => ({
      id: b.id,
      slug: b.slug,
      name: b.name,
      categoryId: b.categoryId,
      categoryName: catMap.get(b.categoryId) ?? null,
      description: b.description,
      phone: b.phone ?? null,
      address: { city: b.address.city, district: b.address.district, street: b.address.street ?? null },
      status: b.status,
      isVerified: b.isVerified,
      isFeatured: false,
      isPopular: false,
      ownerUserId: 'usr_dev_sara',
      ownerName: 'سارا محمدی',
      ownerPhone: '09123456789',
      timezone: 'Asia/Tehran',
      concurrentCapacity: 2,
      paymentMode: b.paymentMode ?? 'at_venue',
      cancelMinMinutesBeforeStart: 120,
      createdAt: b.createdAt
    }))

    const bizMap = new Map(this.businesses.map((b) => [b.id, b.name]))
    this.employees = MOCK_EMPLOYEES.map((e) => ({
      id: e.id,
      businessId: e.businessId,
      businessName: bizMap.get(e.businessId) ?? 'کسب‌وکار',
      userId: e.id === 'emp_sara_pars' ? 'usr_dev_sara' : null,
      firstName: e.firstName,
      lastName: e.lastName,
      displayName: `${e.firstName} ${e.lastName}`.trim(),
      title: e.title ?? null,
      phone: e.phone ?? null,
      status: e.status,
      serviceCount: e.serviceIds.length,
      createdAt: '2026-01-10T08:00:00.000Z'
    }))

    this.categories = MOCK_CATEGORIES.map((c, idx) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      icon: c.icon,
      sortOrder: idx,
      parentId: null,
      parentName: null,
      isActive: true,
      imageUrl: null,
      businessCount: this.businesses.filter((b) => b.categoryId === c.id).length,
      childrenCount: 0,
      professionIds: []
    }))

    this.professions = [
      {
        id: 'prof_hair',
        slug: 'hair-stylist',
        name: 'آرایشگر مو',
        description: 'متخصص کوتاهی، رنگ و لایت و کراتینه',
        isActive: true,
        sortOrder: 0,
        categoryIds: ['cat_beauty'],
        categoryNames: ['زیبایی و آرایش']
      },
      {
        id: 'prof_derma',
        slug: 'dermatologist',
        name: 'پزشک پوست و زیبایی',
        description: 'خدمات تخصصی پوست و لیزر',
        isActive: true,
        sortOrder: 1,
        categoryIds: ['cat_health', 'cat_beauty'],
        categoryNames: ['پزشکی و درمان', 'زیبایی و آرایش']
      }
    ]

    this.services = MOCK_SERVICES.map((s) => ({
      id: s.id,
      businessId: s.businessId,
      businessName: bizMap.get(s.businessId) ?? 'کسب‌وکار',
      name: s.name,
      description: s.description ?? '',
      durationMinutes: s.durationMinutes,
      price: s.price,
      status: s.status,
      paymentMode: 'inherit',
      employeeCount: 2,
      createdAt: '2026-01-10T08:00:00.000Z'
    }))

    const svcMap = new Map(this.services.map((s) => [s.id, s.name]))
    const empMap = new Map(this.employees.map((e) => [e.id, e.displayName]))
    this.bookings = allMockBookings().map((b) => ({
      id: b.id,
      customerId: b.customerId,
      customerName: mockCustomerName(b.customerId),
      customerPhone: '09123456789',
      businessId: b.businessId,
      businessName: bizMap.get(b.businessId) ?? 'کسب‌وکار',
      serviceId: b.serviceId,
      serviceName: svcMap.get(b.serviceId) ?? 'خدمت',
      employeeId: b.employeeId ?? null,
      employeeName: b.employeeId ? (empMap.get(b.employeeId) ?? null) : null,
      resourceKey: b.employeeId ? `emp:${b.employeeId}` : 'biz',
      start: b.start,
      end: b.end,
      status: b.status,
      paymentStatus: b.paymentStatus ?? 'unpaid',
      price: b.price,
      notes: b.notes ?? null,
      cancelledBy: b.cancelledBy ?? null,
      cancelReason: null,
      hasConflict: false,
      createdAt: b.createdAt
    }))

    this.payments = this.bookings
      .filter((b) => b.paymentStatus && b.paymentStatus !== 'unpaid')
      .map((b, idx) => ({
        id: `pay_mock_${idx + 1}`,
        bookingId: b.id,
        userId: b.customerId,
        userName: b.customerName,
        userPhone: b.customerPhone,
        businessId: b.businessId,
        businessName: b.businessName,
        serviceName: b.serviceName,
        amount: b.price,
        status: (b.paymentStatus === 'needs_refund' ? 'needs_refund' : 'paid') as AdminPaymentItem['status'],
        refId: `REF${100200 + idx}`,
        paidAt: b.createdAt,
        createdAt: b.createdAt
      }))
  }

  private recordAudit(action: string, targetType: string, targetId: string, payload: Record<string, unknown> = {}) {
    void this.auth
    const actor = 'usr_dev_sara'
    this.audit.unshift({
      id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      actorUserId: actor,
      action,
      targetType,
      targetId,
      payload,
      beforeState: null,
      afterState: null,
      actorIp: '127.0.0.1',
      userAgent: 'mock-admin',
      requestId: null,
      createdAt: new Date().toISOString()
    })
  }

  async getOverview(): Promise<AdminOverview> {
    return {
      kpis: {
        usersTotal: this.users.filter((u) => !u.deletedAt).length,
        usersActive: this.users.filter((u) => !u.deletedAt && u.status === 'active').length,
        businessesTotal: this.businesses.length,
        businessesActive: this.businesses.filter((b) => b.status === 'active').length,
        businessesPending: this.businesses.filter((b) => b.status === 'pending_review').length,
        employeesTotal: this.employees.length,
        bookingsTotal: this.bookings.length,
        bookingsPending: this.bookings.filter((b) => b.status === 'pending').length,
        paymentsPaid: this.payments.filter((p) => p.status === 'paid').length,
        paymentsNeedsRefund: this.payments.filter((p) => p.status === 'needs_refund').length
      },
      pendingBusinesses: this.businesses.filter((b) => b.status === 'pending_review').slice(0, 5),
      needsRefundPayments: this.payments
        .filter((p) => p.status === 'needs_refund')
        .slice(0, 5)
        .map((p) => ({
          id: p.id,
          bookingId: p.bookingId,
          userId: p.userId,
          amount: p.amount,
          status: p.status,
          authority: `A0000000000000000000000000000000${p.id.slice(-4)}`,
          refId: p.refId,
          paidAt: p.paidAt,
          metadata: null,
          actions: []
        }))
    }
  }

  async listUsers(query: Parameters<AdminService['listUsers']>[0] = {}) {
    let rows = this.users.filter((u) => !u.deletedAt)
    if (query.status) rows = rows.filter((u) => u.status === query.status)
    if (query.adminRole === 'none') rows = rows.filter((u) => !u.adminRole)
    else if (query.adminRole) rows = rows.filter((u) => u.adminRole === query.adminRole)
    if (query.q?.trim()) {
      const q = query.q.trim().toLowerCase()
      rows = rows.filter(
        (u) => u.fullName.toLowerCase().includes(q) || u.phone.includes(q)
      )
    }
    return paginate(rows, query.page, query.perPage)
  }

  async getUser(id: EntityId): Promise<AdminUserDetail> {
    const u = this.users.find((x) => x.id === id)
    if (!u) throw new Error('کاربر پیدا نشد.')
    return {
      ...u,
      stats: {
        bookingCount: this.bookings.filter((b) => b.customerId === id).length,
        paymentCount: this.payments.filter((p) => p.userId === id).length,
        ownedBusinessCount: this.businesses.filter((b) => b.ownerUserId === id).length,
        employeeProfileCount: this.employees.filter((e) => e.userId === id).length
      }
    }
  }

  async updateUser(id: EntityId, input: Parameters<AdminService['updateUser']>[1]) {
    const u = this.users.find((x) => x.id === id)
    if (!u) throw new Error('کاربر پیدا نشد.')
    if (input.firstName !== undefined && input.firstName !== null) u.firstName = input.firstName
    if (input.lastName !== undefined && input.lastName !== null) u.lastName = input.lastName
    u.fullName = `${u.firstName} ${u.lastName}`.trim()
    if (input.email !== undefined) u.email = input.email
    if (input.marketingOptIn !== undefined) u.marketingOptIn = input.marketingOptIn
    if (input.adminRole !== undefined) {
      u.adminRole = input.adminRole
      u.isSystemAdmin = Boolean(input.adminRole)
      setMockAdminRole(u.phone, input.adminRole)
    }
    this.recordAudit('admin.user.update', 'user', id, input)
    return { ...u }
  }

  async grantAdminByPhone(input: Parameters<AdminService['grantAdminByPhone']>[0]): Promise<AdminUserItem> {
    const phone = normalizeDigits(input.phone).replace(/\s/g, '')
    if (!isValidIranianMobile(phone)) {
      throw new Error('شماره موبایل معتبر وارد کنید.')
    }
    let u = this.users.find((x) => x.phone === phone)
    if (u) {
      if (input.firstName !== undefined && input.firstName !== null) u.firstName = input.firstName
      if (input.lastName !== undefined && input.lastName !== null) u.lastName = input.lastName
      u.fullName = `${u.firstName} ${u.lastName}`.trim() || u.phone
      u.adminRole = input.adminRole
      u.isSystemAdmin = input.adminRole !== null
    } else {
      if (!input.adminRole) {
        throw new Error('کاربری با این شماره یافت نشد.')
      }
      u = {
        id: `usr_admin_${Date.now()}`,
        registrationSeq: this.users.length + 1,
        phone,
        email: null,
        firstName: input.firstName?.trim() || 'مدیر',
        lastName: input.lastName?.trim() || 'سیستم',
        fullName: `${input.firstName?.trim() || 'مدیر'} ${input.lastName?.trim() || 'سیستم'}`.trim(),
        avatarUrl: null,
        status: 'active',
        statusReason: null,
        suspendedAt: null,
        lastLoginAt: null,
        marketingOptIn: false,
        marketingConsentAt: null,
        isSystemAdmin: true,
        adminRole: input.adminRole,
        createdAt: new Date().toISOString(),
        deletedAt: null
      }
      this.users.unshift(u)
    }
    setMockAdminRole(phone, input.adminRole)
    this.recordAudit('admin.user.grant_admin', 'user', u.id, { phone, adminRole: input.adminRole })
    return { ...u }
  }

  async setUserStatus(id: EntityId, status: AdminUserStatus, reason?: string) {
    const u = this.users.find((x) => x.id === id)
    if (!u) throw new Error('کاربر پیدا نشد.')
    u.status = status
    u.statusReason = reason ?? null
    u.suspendedAt = status === 'suspended' ? new Date().toISOString() : null
    this.recordAudit('admin.user.status', 'user', id, { status, reason })
    return this.getUser(id)
  }

  async deleteUser(id: EntityId) {
    const u = this.users.find((x) => x.id === id)
    if (!u) throw new Error('کاربر پیدا نشد.')
    u.deletedAt = new Date().toISOString()
    u.status = 'inactive'
    this.recordAudit('admin.user.delete', 'user', id)
    return { deleted: true as const, id }
  }

  async listUserActivity(id: EntityId, query: { page?: number; perPage?: number } = {}) {
    const items: AdminUserActivityItem[] = [
      {
        id: 'act_1',
        userId: id,
        sessionId: 'sess_mock',
        eventType: 'auth.login',
        entityType: 'user',
        entityId: id,
        metadata: {},
        platform: 'web',
        appVersion: '1.0.0',
        ipAddress: '127.0.0.1',
        createdAt: new Date().toISOString()
      }
    ]
    return paginate(items, query.page, query.perPage)
  }

  async listUserBookings(id: EntityId, query: { page?: number; perPage?: number } = {}) {
    const rows = this.bookings
      .filter((b) => b.customerId === id)
      .map((b) => ({ ...b }))
    return paginate(rows, query.page, query.perPage)
  }

  async listUserPayments(id: EntityId, query: { page?: number; perPage?: number } = {}) {
    const rows = this.payments
      .filter((p) => p.userId === id)
      .map((p) => ({ ...p }))
    return paginate(rows, query.page, query.perPage)
  }

  async listBusinesses(query: Parameters<AdminService['listBusinesses']>[0] = {}) {
    let rows = [...this.businesses]
    if (query.status) rows = rows.filter((b) => b.status === query.status)
    if (query.categoryId) rows = rows.filter((b) => b.categoryId === query.categoryId)
    if (query.city) rows = rows.filter((b) => b.address.city.includes(query.city!))
    if (query.isVerified !== undefined) rows = rows.filter((b) => b.isVerified === query.isVerified)
    if (query.q?.trim()) {
      const q = query.q.trim().toLowerCase()
      rows = rows.filter(
        (b) => b.name.toLowerCase().includes(q) || b.slug.toLowerCase().includes(q)
      )
    }
    return paginate(rows, query.page, query.perPage)
  }

  async createBusiness(input: Parameters<AdminService['createBusiness']>[0]) {
    const id = `biz_${Date.now()}`
    const created: AdminBusinessItem = {
      id,
      slug: `biz-${Date.now()}`,
      name: input.name,
      categoryId: input.categoryId,
      categoryName: this.categories.find((c) => c.id === input.categoryId)?.name ?? null,
      description: input.description ?? '',
      phone: input.phone ?? null,
      address: { city: input.city ?? 'تهران', district: input.district ?? 'مرکز', street: null },
      status: input.status ?? 'active',
      isVerified: true,
      ownerUserId: input.ownerUserId,
      ownerName: 'کاربر',
      ownerPhone: null,
      timezone: 'Asia/Tehran',
      concurrentCapacity: input.concurrentCapacity ?? 1,
      paymentMode: input.paymentMode ?? 'at_venue',
      cancelMinMinutesBeforeStart: null,
      createdAt: new Date().toISOString()
    }
    this.businesses.unshift(created)
    this.recordAudit('admin.business.create', 'business', id)
    return this.getBusiness(id)
  }

  async getBusiness(id: EntityId): Promise<AdminBusinessDetail> {
    const b = this.businesses.find((x) => x.id === id)
    if (!b) throw new Error('کسب‌وکار پیدا نشد.')
    return {
      ...b,
      stats: {
        employeeCount: this.employees.filter((e) => e.businessId === id).length,
        serviceCount: this.services.filter((s) => s.businessId === id).length,
        bookingCount: this.bookings.filter((bk) => bk.businessId === id).length,
        liveBookingCount: this.bookings.filter(
          (bk) => bk.businessId === id && (bk.status === 'pending' || bk.status === 'confirmed')
        ).length
      }
    }
  }

  async updateBusiness(id: EntityId, input: Parameters<AdminService['updateBusiness']>[1]) {
    const b = this.businesses.find((x) => x.id === id)
    if (!b) throw new Error('کسب‌وکار پیدا نشد.')
    if (input.name !== undefined) b.name = input.name
    if (input.categoryId !== undefined) b.categoryId = input.categoryId
    if (input.description !== undefined) b.description = input.description
    if (input.city !== undefined) b.address.city = input.city
    if (input.district !== undefined) b.address.district = input.district
    if (input.phone !== undefined) b.phone = input.phone
    if (input.isVerified !== undefined) b.isVerified = input.isVerified
    if (input.isFeatured !== undefined) b.isFeatured = input.isFeatured
    if (input.isPopular !== undefined) b.isPopular = input.isPopular
    if (input.paymentMode !== undefined) b.paymentMode = input.paymentMode
    if (input.concurrentCapacity !== undefined) b.concurrentCapacity = input.concurrentCapacity
    this.recordAudit('admin.business.update', 'business', id, input)
    return this.getBusiness(id)
  }

  async setBusinessStatus(id: EntityId, status: BusinessStatus, note?: string) {
    const b = this.businesses.find((x) => x.id === id)
    if (!b) throw new Error('کسب‌وکار پیدا نشد.')
    b.status = status
    if (status === 'active') b.isVerified = true
    this.recordAudit('admin.business.status', 'business', id, { status, note })
    return this.getBusiness(id)
  }

  async deleteBusiness(id: EntityId) {
    this.businesses = this.businesses.filter((b) => b.id !== id)
    this.recordAudit('admin.business.delete', 'business', id)
    return { deleted: true as const, id }
  }

  async listBusinessEmployees(id: EntityId, query: { page?: number; perPage?: number } = {}) {
    return paginate(this.employees.filter((e) => e.businessId === id), query.page, query.perPage)
  }

  async listBusinessServices(id: EntityId, query: { page?: number; perPage?: number } = {}) {
    return paginate(this.services.filter((s) => s.businessId === id), query.page, query.perPage)
  }

  async getBusinessSchedules(id: EntityId): Promise<AdminBusinessScheduleView> {
    const bizSched = MOCK_SCHEDULES.find((s) => s.businessId === id && !s.employeeId)
    const days = bizSched?.days ?? []
    const emps = this.employees.filter((e) => e.businessId === id)
    return {
      businessId: id,
      timezone: 'Asia/Tehran',
      businessSummary: buildScheduleSummary(days),
      businessDays: days,
      employees: emps.map((e) => {
        const empSched = MOCK_SCHEDULES.find((s) => s.businessId === id && s.employeeId === e.id)
        return {
          employeeId: e.id,
          displayName: e.displayName,
          source: empSched ? 'custom' : 'business-default',
          summary: buildScheduleSummary(empSched?.days ?? days)
        }
      })
    }
  }

  async listBusinessBookings(id: EntityId, query: { page?: number; perPage?: number } = {}) {
    return paginate(
      this.bookings.filter((b) => b.businessId === id).map((b) => ({ ...b })),
      query.page,
      query.perPage
    )
  }

  async listBusinessActivity(id: EntityId, query: { page?: number; perPage?: number } = {}) {
    return paginate(
      this.audit.filter((a) => a.targetId === id),
      query.page,
      query.perPage
    )
  }

  async listEmployees(query: Parameters<AdminService['listEmployees']>[0] = {}) {
    let rows = [...this.employees]
    if (query.businessId) rows = rows.filter((e) => e.businessId === query.businessId)
    if (query.status) rows = rows.filter((e) => e.status === query.status)
    if (query.linked === true) rows = rows.filter((e) => Boolean(e.userId))
    if (query.linked === false) rows = rows.filter((e) => !e.userId)
    if (query.q?.trim()) {
      const q = query.q.trim().toLowerCase()
      rows = rows.filter((e) => e.displayName.toLowerCase().includes(q))
    }
    return paginate(rows, query.page, query.perPage)
  }

  async createEmployee(input: Parameters<AdminService['createEmployee']>[0]) {
    const id = `emp_${Date.now()}`
    const biz = this.businesses.find((b) => b.id === input.businessId)
    const created: AdminEmployeeItem = {
      id,
      businessId: input.businessId,
      businessName: biz?.name ?? 'کسب‌وکار',
      userId: null,
      firstName: input.firstName,
      lastName: input.lastName,
      displayName: `${input.firstName} ${input.lastName}`.trim(),
      title: input.title ?? null,
      phone: input.phone ?? null,
      status: input.status ?? 'active',
      serviceCount: 0,
      createdAt: new Date().toISOString()
    }
    this.employees.unshift(created)
    this.recordAudit('admin.employee.create', 'employee', id)
    return this.getEmployee(id)
  }

  async getEmployee(id: EntityId): Promise<AdminEmployeeDetail> {
    const e = this.employees.find((x) => x.id === id)
    if (!e) throw new Error('پرسنل پیدا نشد.')
    const svcs = this.services.filter((s) => s.businessId === e.businessId).slice(0, 3)
    return {
      ...e,
      linkedUserPhone: e.userId ? '09123456789' : null,
      avatarUrl: null,
      serviceIds: svcs.map((s) => s.id),
      services: svcs.map((s) => ({
        id: s.id,
        name: s.name,
        durationMinutes: s.durationMinutes,
        price: s.price,
        status: s.status
      })),
      bookingCount: this.bookings.filter((b) => b.employeeId === id).length,
      updatedAt: e.createdAt
    }
  }

  async updateEmployee(id: EntityId, input: Parameters<AdminService['updateEmployee']>[1]) {
    const e = this.employees.find((x) => x.id === id)
    if (!e) throw new Error('پرسنل پیدا نشد.')
    if (input.firstName !== undefined) e.firstName = input.firstName
    if (input.lastName !== undefined) e.lastName = input.lastName
    e.displayName = `${e.firstName} ${e.lastName}`.trim()
    if (input.title !== undefined) e.title = input.title
    if (input.phone !== undefined) e.phone = input.phone
    if (input.status !== undefined) e.status = input.status
    if (input.businessId !== undefined) {
      e.businessId = input.businessId
      e.businessName = this.businesses.find((b) => b.id === input.businessId)?.name ?? e.businessName
    }
    this.recordAudit('admin.employee.update', 'employee', id, input)
    return this.getEmployee(id)
  }

  async setEmployeeStatus(id: EntityId, status: EmployeeStatus) {
    return this.updateEmployee(id, { status })
  }

  async assignEmployeeServices(id: EntityId, serviceIds: EntityId[]) {
    this.recordAudit('admin.employee.assign_services', 'employee', id, { serviceIds })
    return this.getEmployee(id)
  }

  async listEmployeeBookings(id: EntityId, query: { page?: number; perPage?: number } = {}) {
    return paginate(
      this.bookings.filter((b) => b.employeeId === id).map((b) => ({ ...b })),
      query.page,
      query.perPage
    )
  }

  async listCategories(query: Parameters<AdminService['listCategories']>[0] = {}) {
    let rows = [...this.categories]
    if (query.isActive !== undefined) rows = rows.filter((c) => c.isActive === query.isActive)
    if (query.q?.trim()) {
      const q = query.q.trim().toLowerCase()
      rows = rows.filter((c) => c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q))
    }
    return paginate(rows, query.page, query.perPage)
  }

  async createCategory(input: Parameters<AdminService['createCategory']>[0]) {
    const item: AdminCategoryItem = {
      id: `cat_${Date.now()}`,
      slug: input.slug,
      name: input.name,
      icon: input.icon ?? 'i-lucide-sparkles',
      sortOrder: input.sortOrder ?? this.categories.length,
      parentId: input.parentId ?? null,
      parentName: null,
      isActive: input.isActive ?? true,
      imageUrl: input.imageUrl ?? null,
      businessCount: 0,
      childrenCount: 0,
      professionIds: []
    }
    this.categories.push(item)
    return item
  }

  async updateCategory(id: EntityId, input: Parameters<AdminService['updateCategory']>[1]) {
    const c = this.categories.find((x) => x.id === id)
    if (!c) throw new Error('دسته‌بندی پیدا نشد.')
    Object.assign(c, input)
    return { ...c }
  }

  async deleteCategory(id: EntityId) {
    this.categories = this.categories.filter((c) => c.id !== id)
    return { deleted: true as const, id }
  }

  async listProfessions(query: Parameters<AdminService['listProfessions']>[0] = {}) {
    let rows = [...this.professions]
    if (query.isActive !== undefined) rows = rows.filter((p) => p.isActive === query.isActive)
    if (query.q?.trim()) {
      const q = query.q.trim().toLowerCase()
      rows = rows.filter((p) => p.name.toLowerCase().includes(q) || p.slug.toLowerCase().includes(q))
    }
    return paginate(rows, query.page, query.perPage)
  }

  async createProfession(input: Parameters<AdminService['createProfession']>[0]) {
    const item: AdminProfessionItem = {
      id: `prof_${Date.now()}`,
      slug: input.slug,
      name: input.name,
      description: input.description ?? '',
      isActive: input.isActive ?? true,
      sortOrder: input.sortOrder ?? this.professions.length,
      categoryIds: input.categoryIds ?? []
    }
    this.professions.push(item)
    return item
  }

  async updateProfession(id: EntityId, input: Parameters<AdminService['updateProfession']>[1]) {
    const p = this.professions.find((x) => x.id === id)
    if (!p) throw new Error('حرفه پیدا نشد.')
    Object.assign(p, input)
    return { ...p }
  }

  async deleteProfession(id: EntityId) {
    this.professions = this.professions.filter((p) => p.id !== id)
    return { deleted: true as const, id }
  }

  async listBookings(query: Parameters<AdminService['listBookings']>[0] = {}) {
    let rows = [...this.bookings]
    if (query.status) rows = rows.filter((b) => b.status === query.status)
    if (query.paymentStatus) rows = rows.filter((b) => b.paymentStatus === query.paymentStatus)
    if (query.businessId) rows = rows.filter((b) => b.businessId === query.businessId)
    if (query.conflictsOnly) rows = rows.filter((b) => b.hasConflict)
    if (query.q?.trim()) {
      const q = query.q.trim().toLowerCase()
      rows = rows.filter(
        (b) =>
          b.customerName.toLowerCase().includes(q) ||
          b.businessName.toLowerCase().includes(q) ||
          b.serviceName.toLowerCase().includes(q)
      )
    }
    return paginate(rows, query.page, query.perPage)
  }

  async getBooking(id: EntityId): Promise<AdminBookingDetail> {
    const b = this.bookings.find((x) => x.id === id)
    if (!b) throw new Error('نوبت پیدا نشد.')
    return {
      ...b,
      conflictingBookingIds: [],
      events: [
        {
          id: 'ev_1',
          eventType: 'created',
          actorUserId: b.customerId,
          payload: {},
          createdAt: b.createdAt
        }
      ],
      payments: []
    }
  }

  async cancelBooking(id: EntityId, reason?: string) {
    const b = this.bookings.find((x) => x.id === id)
    if (!b) throw new Error('نوبت پیدا نشد.')
    b.status = 'cancelled'
    b.cancelReason = reason ?? 'لغو توسط مدیر سیستم'
    this.recordAudit('admin.booking.cancel', 'booking', id, { reason })
    return this.getBooking(id)
  }

  async rescheduleBooking(id: EntityId, start: string, end: string) {
    const b = this.bookings.find((x) => x.id === id)
    if (!b) throw new Error('نوبت پیدا نشد.')
    b.start = start
    b.end = end
    this.recordAudit('admin.booking.reschedule', 'booking', id, { start, end })
    return this.getBooking(id)
  }

  async listServices(query: Parameters<AdminService['listServices']>[0] = {}) {
    let rows = [...this.services]
    if (query.status) rows = rows.filter((s) => s.status === query.status)
    if (query.businessId) rows = rows.filter((s) => s.businessId === query.businessId)
    if (query.paymentMode) rows = rows.filter((s) => s.paymentMode === query.paymentMode)
    if (query.q?.trim()) {
      const q = query.q.trim().toLowerCase()
      rows = rows.filter((s) => s.name.toLowerCase().includes(q) || s.businessName.toLowerCase().includes(q))
    }
    return paginate(rows, query.page, query.perPage)
  }

  async updateService(id: EntityId, input: Parameters<AdminService['updateService']>[1]) {
    const s = this.services.find((x) => x.id === id)
    if (!s) throw new Error('سرویس پیدا نشد.')
    Object.assign(s, input)
    this.recordAudit('admin.service.update', 'service', id, input)
    return { ...s }
  }

  async listPayments(query: Parameters<AdminService['listPayments']>[0] = {}) {
    let rows = [...this.payments]
    if (query.status) rows = rows.filter((p) => p.status === query.status)
    if (query.userId) rows = rows.filter((p) => p.userId === query.userId)
    if (query.businessId) rows = rows.filter((p) => p.businessId === query.businessId)
    if (query.q?.trim()) {
      const q = query.q.trim().toLowerCase()
      rows = rows.filter(
        (p) =>
          p.userName.toLowerCase().includes(q) ||
          (p.refId?.toLowerCase().includes(q) ?? false)
      )
    }
    return paginate(rows, query.page, query.perPage)
  }

  async getPayment(id: EntityId): Promise<AdminPaymentOpsDetail> {
    const p = this.payments.find((x) => x.id === id)
    if (!p) throw new Error('پرداخت پیدا نشد.')
    return {
      id: p.id,
      bookingId: p.bookingId,
      userId: p.userId,
      amount: p.amount,
      status: p.status,
      authority: `A0000000000000000000000000000000${p.id.slice(-4)}`,
      refId: p.refId,
      paidAt: p.paidAt,
      metadata: null,
      actions: []
    }
  }

  async attemptRefund(id: EntityId, note?: string) {
    const p = this.payments.find((x) => x.id === id)
    if (!p) throw new Error('پرداخت پیدا نشد.')
    p.status = 'refunded'
    this.recordAudit('payment.refund_attempt', 'payment', id, { note })
    return this.getPayment(id)
  }

  async addPaymentNote(id: EntityId, note: string) {
    this.recordAudit('payment.refund_note', 'payment', id, { note })
    return this.getPayment(id)
  }

  private campaigns: AdminCampaignItem[] = []
  private packages: AdminPackageItem[] = [
    {
      id: 'pkg_welcome',
      name: 'بسته خوش‌آمدگویی',
      description: '۱ نوبت هدیه برای اولین رزرو',
      priceToman: 0,
      isFreeGrant: true,
      validDays: 30,
      includedCredits: 1,
      scopeCategoryId: null,
      scopeBusinessId: null,
      isActive: true,
      createdAt: new Date().toISOString()
    }
  ]

  private discounts: AdminDiscountItem[] = [
    {
      id: 'disc_nobati10',
      code: 'NOBATI10',
      title: 'تخفیف ۱۰ درصدی نوبتی',
      type: 'percent',
      value: 10,
      maxDiscountToman: 100_000,
      minOrderToman: 0,
      usageLimitTotal: 500,
      usageLimitPerUser: 1,
      usedCount: 12,
      scopeType: 'global',
      scopeId: null,
      startsAt: null,
      endsAt: null,
      isActive: true,
      createdAt: new Date().toISOString()
    }
  ]

  private reviews: AdminReviewItem[] = [
    {
      id: 'rev_mock_1',
      businessId: 'biz_barber_1',
      businessName: 'آرایشگاه کلاسیک',
      userId: 'usr_1',
      authorName: 'سارا محمدی',
      rating: 5,
      comment: 'برخورد عالی و نوبت‌دهی دقیق!',
      status: 'pending',
      moderatedAt: null,
      createdAt: new Date().toISOString()
    }
  ]

  private supportTickets: AdminSupportTicketItem[] = [
    {
      id: 'tkt_mock_1',
      userId: 'usr_1',
      userName: 'سارا محمدی',
      userPhone: '09120000001',
      subject: 'سوال درباره لغو نوبت',
      category: 'booking',
      message: 'چند ساعت قبل از نوبت می‌توانم رایگان لغو کنم؟',
      status: 'open',
      adminReply: null,
      repliedAt: null,
      createdAt: new Date().toISOString()
    }
  ]

  private banners: AdminBannerItem[] = [
    {
      id: 'banner_1',
      title: 'رزرو آنلاین بدون معطلی در نوبتی',
      subtitle: 'اولین نوبت خود را با کد NOBATI10 ثبت کنید',
      imageUrl: null,
      linkUrl: '/search',
      placement: 'home_top',
      sortOrder: 0,
      isActive: true,
      createdAt: new Date().toISOString()
    }
  ]

  private settings: AdminPlatformSettingItem[] = [
    {
      key: 'cancel_min_minutes_default',
      value: 120,
      description: 'حداقل زمان مجاز لغو نوبت قبل از شروع (دقیقه)',
      updatedByUserId: 'usr_admin',
      updatedAt: new Date().toISOString()
    },
    {
      key: 'booking_horizon_days_default',
      value: 30,
      description: 'افق زمانی باز برای رزرو (روز)',
      updatedByUserId: 'usr_admin',
      updatedAt: new Date().toISOString()
    },
    {
      key: 'maintenance_mode',
      value: false,
      description: 'حالت تعمیرات پلتفرم',
      updatedByUserId: 'usr_admin',
      updatedAt: new Date().toISOString()
    }
  ]

  async listAudit(query: Parameters<AdminService['listAudit']>[0] = {}) {
    let rows = [...this.audit]
    if (query.targetType) rows = rows.filter((a) => a.targetType === query.targetType)
    if (query.targetId) rows = rows.filter((a) => a.targetId === query.targetId)
    if (query.q?.trim()) {
      const q = query.q.trim().toLowerCase()
      rows = rows.filter((a) => a.action.toLowerCase().includes(q) || a.targetId.toLowerCase().includes(q))
    }
    return paginate(rows, query.page, query.perPage)
  }

  // Wave 6 (M4)
  async previewSegment(
    ruleSpec: Parameters<AdminService['previewSegment']>[0],
    sampleLimit = 10
  ): Promise<AdminSegmentPreview> {
    let matched = this.users.filter((u) => !u.deletedAt && u.status === 'active')
    if (ruleSpec.minRegistrationSeq !== undefined) {
      matched = matched.filter((u) => (u.registrationSeq ?? 0) >= ruleSpec.minRegistrationSeq!)
    }
    if (ruleSpec.maxRegistrationSeq !== undefined) {
      matched = matched.filter((u) => (u.registrationSeq ?? 0) <= ruleSpec.maxRegistrationSeq!)
    }
    if (ruleSpec.marketingOptInOnly) {
      matched = matched.filter((u) => u.marketingOptIn)
    }
    return {
      count: matched.length,
      sampleUsers: matched.slice(0, sampleLimit).map((u) => ({
        id: u.id,
        phone: u.phone,
        firstName: u.firstName,
        lastName: u.lastName,
        registrationSeq: u.registrationSeq,
        createdAt: u.createdAt
      }))
    }
  }

  async listCampaigns(query: Parameters<AdminService['listCampaigns']>[0] = {}) {
    let rows = [...this.campaigns]
    if (query.status) rows = rows.filter((c) => c.status === query.status)
    return paginate(rows, query.page, query.perPage)
  }

  async createCampaign(input: Parameters<AdminService['createCampaign']>[0]): Promise<AdminCampaignItem> {
    const created: AdminCampaignItem = {
      id: `cmp_${Date.now()}`,
      name: input.name,
      description: input.description ?? '',
      status: 'draft',
      channel: input.channel ?? 'in_app',
      ruleSpec: input.ruleSpec,
      rewardType: input.rewardType ?? 'none',
      rewardPackageId: input.rewardPackageId ?? null,
      rewardDiscountId: input.rewardDiscountId ?? null,
      messageTitle: input.messageTitle,
      messageBody: input.messageBody,
      dryRunCount: null,
      dryRunAt: null,
      approvedAt: null,
      executedCount: 0,
      lastExecutedAt: null,
      createdAt: new Date().toISOString()
    }
    this.campaigns.unshift(created)
    this.recordAudit('admin.campaign.create', 'campaign', created.id, input)
    return created
  }

  async dryRunCampaign(id: EntityId) {
    const cmp = this.campaigns.find((c) => c.id === id)
    if (!cmp) throw new Error('کمپین پیدا نشد.')
    const preview = await this.previewSegment(cmp.ruleSpec)
    cmp.dryRunCount = preview.count
    cmp.dryRunAt = new Date().toISOString()
    return { campaign: { ...cmp }, preview }
  }

  async executeCampaign(id: EntityId) {
    const cmp = this.campaigns.find((c) => c.id === id)
    if (!cmp) throw new Error('کمپین پیدا نشد.')
    if (!cmp.dryRunAt) throw new Error('ابتدا پیش‌نمایش (Dry-Run) کمپین را اجرا کنید.')
    const preview = await this.previewSegment(cmp.ruleSpec)
    cmp.status = 'completed'
    cmp.approvedAt = new Date().toISOString()
    cmp.executedCount = preview.count
    cmp.lastExecutedAt = new Date().toISOString()
    this.recordAudit('admin.campaign.execute', 'campaign', id, { sentCount: preview.count })
    return { campaign: { ...cmp }, sentCount: preview.count }
  }

  async listPackages(query: Parameters<AdminService['listPackages']>[0] = {}) {
    return paginate(this.packages, query.page, query.perPage)
  }

  async createPackage(input: Parameters<AdminService['createPackage']>[0]): Promise<AdminPackageItem> {
    const created: AdminPackageItem = {
      id: `pkg_${Date.now()}`,
      name: input.name,
      description: input.description ?? '',
      priceToman: input.priceToman ?? 0,
      isFreeGrant: input.isFreeGrant ?? false,
      validDays: input.validDays ?? 30,
      includedCredits: input.includedCredits ?? 1,
      scopeCategoryId: null,
      scopeBusinessId: null,
      isActive: input.isActive ?? true,
      createdAt: new Date().toISOString()
    }
    this.packages.unshift(created)
    return created
  }

  async deletePackage(id: EntityId) {
    this.packages = this.packages.filter((p) => p.id !== id)
    return { deleted: true as const, id }
  }

  async grantPackage(id: EntityId, userId: EntityId) {
    this.recordAudit('admin.package.grant', 'user_package', id, { userId })
    return { id: `upkg_${Date.now()}` }
  }

  async listDiscounts(query: Parameters<AdminService['listDiscounts']>[0] = {}) {
    return paginate(this.discounts, query.page, query.perPage)
  }

  async createDiscount(input: Parameters<AdminService['createDiscount']>[0]): Promise<AdminDiscountItem> {
    const created: AdminDiscountItem = {
      id: `disc_${Date.now()}`,
      code: input.code.trim().toUpperCase(),
      title: input.title,
      type: input.type,
      value: input.value,
      maxDiscountToman: input.maxDiscountToman ?? null,
      minOrderToman: input.minOrderToman ?? 0,
      usageLimitTotal: input.usageLimitTotal ?? null,
      usageLimitPerUser: input.usageLimitPerUser ?? 1,
      usedCount: 0,
      scopeType: input.scopeType ?? 'global',
      scopeId: input.scopeId ?? null,
      startsAt: null,
      endsAt: null,
      isActive: input.isActive ?? true,
      createdAt: new Date().toISOString()
    }
    this.discounts.unshift(created)
    return created
  }

  async updateDiscount(id: EntityId, input: Parameters<AdminService['updateDiscount']>[1]) {
    const row = this.discounts.find((d) => d.id === id)
    if (!row) throw new Error('کد تخفیف پیدا نشد.')
    if (input.isActive !== undefined) row.isActive = input.isActive
    if (input.title !== undefined) row.title = input.title
    return { ...row }
  }

  async deleteDiscount(id: EntityId) {
    this.discounts = this.discounts.filter((d) => d.id !== id)
    return { deleted: true as const, id }
  }

  async broadcastNotification(input: Parameters<AdminService['broadcastNotification']>[0]) {
    this.recordAudit('admin.notification.broadcast', 'notification', 'broadcast', input)
    return { sentCount: this.users.length }
  }

  async listReviews(query: Parameters<AdminService['listReviews']>[0] = {}) {
    let rows = [...this.reviews]
    if (query.status) rows = rows.filter((r) => r.status === query.status)
    return paginate(rows, query.page, query.perPage)
  }

  async moderateReview(id: EntityId, decision: 'approved' | 'rejected') {
    const row = this.reviews.find((r) => r.id === id)
    if (!row) throw new Error('نظر پیدا نشد.')
    row.status = decision
    row.moderatedAt = new Date().toISOString()
    this.recordAudit(`admin.review.${decision}`, 'review', id)
    return { ...row }
  }

  async listSupportTickets(query: Parameters<AdminService['listSupportTickets']>[0] = {}) {
    let rows = [...this.supportTickets]
    if (query.status) rows = rows.filter((t) => t.status === query.status)
    return paginate(rows, query.page, query.perPage)
  }

  async replySupportTicket(id: EntityId, input: Parameters<AdminService['replySupportTicket']>[1]) {
    const row = this.supportTickets.find((t) => t.id === id)
    if (!row) throw new Error('تیکت پیدا نشد.')
    row.status = input.status
    if (input.adminReply) {
      row.adminReply = input.adminReply
      row.repliedAt = new Date().toISOString()
    }
    this.recordAudit('admin.support.reply', 'support_ticket', id, input)
    return { ...row }
  }

  private toAdminBannerItem(b: Banner): AdminBannerItem {
    return {
      id: b.id,
      title: b.title ?? null,
      subtitle: null,
      image: b.image,
      imageUrl: b.image,
      link: b.link ?? null,
      linkUrl: b.link ?? null,
      placement: 'home_top',
      order: b.order ?? null,
      sortOrder: b.order ?? null,
      active: b.active,
      isActive: b.active,
      createdAt: b.createdAt ?? new Date().toISOString()
    }
  }

  async listBanners() {
    return listMockBanners(false).map(b => this.toAdminBannerItem(b))
  }

  async createBanner(input: Parameters<AdminService['createBanner']>[0]): Promise<AdminBannerItem> {
    const created = createMockBanner({
      image: (input.image ?? input.imageUrl ?? '').trim(),
      active: input.active ?? input.isActive ?? true,
      ...(input.title?.trim() ? { title: input.title.trim() } : {}),
      ...(input.link?.trim() || input.linkUrl?.trim()
        ? { link: (input.link ?? input.linkUrl ?? '').trim() }
        : {}),
      ...(typeof (input.order ?? input.sortOrder) === 'number'
        ? { order: (input.order ?? input.sortOrder)! }
        : {})
    })
    return this.toAdminBannerItem(created)
  }

  async updateBanner(id: EntityId, input: Parameters<AdminService['updateBanner']>[1]) {
    const updated = updateMockBanner(id, {
      ...(input.image !== undefined || input.imageUrl !== undefined
        ? { image: (input.image ?? input.imageUrl ?? '').trim() }
        : {}),
      ...(input.active !== undefined || input.isActive !== undefined
        ? { active: input.active ?? input.isActive }
        : {}),
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.link !== undefined || input.linkUrl !== undefined
        ? { link: input.link !== undefined ? input.link : input.linkUrl }
        : {}),
      ...(input.order !== undefined || input.sortOrder !== undefined
        ? { order: input.order !== undefined ? input.order : input.sortOrder }
        : {})
    })
    return this.toAdminBannerItem(updated)
  }

  async deleteBanner(id: EntityId) {
    deleteMockBanner(id)
    return { deleted: true as const, id }
  }

  async listSettings() {
    return [...this.settings]
  }

  async upsertSetting(input: Parameters<AdminService['upsertSetting']>[0]) {
    const existing = this.settings.find((s) => s.key === input.key)
    const now = new Date().toISOString()
    if (existing) {
      existing.value = input.value
      if (input.description !== undefined) existing.description = input.description
      existing.updatedAt = now
      return { ...existing }
    }
    const created: AdminPlatformSettingItem = {
      key: input.key,
      value: input.value,
      description: input.description ?? null,
      updatedByUserId: 'usr_admin',
      updatedAt: now
    }
    this.settings.push(created)
    return created
  }

  async getReportsSummary(): Promise<AdminReportsSummary> {
    return {
      usersCount: this.users.length,
      activeBusinessesCount: this.businesses.filter((b) => b.status === 'active').length,
      totalBookingsCount: this.bookings.length,
      confirmedBookingsCount: this.bookings.filter((b) => b.status === 'confirmed').length,
      cancelledBookingsCount: this.bookings.filter((b) => b.status === 'cancelled').length,
      verifiedRevenueToman: this.payments
        .filter((p) => p.status === 'paid')
        .reduce((sum, p) => sum + p.amount, 0),
      discountsRedeemedCount: this.discounts.reduce((sum, d) => sum + d.usedCount, 0),
      activeCampaignsCount: this.campaigns.filter((c) => c.status === 'active').length,
      openSupportTicketsCount: this.supportTickets.filter((t) => t.status === 'open').length,
      generatedAt: new Date().toISOString()
    }
  }

  async exportReportsCsv(dataset: 'bookings' | 'payments', limit = 1000): Promise<string> {
    const safeCell = (raw: unknown) => {
      const s = raw === null || raw === undefined ? '' : String(raw)
      const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
      return /[",\n\r]/.test(neutralized) ? `"${neutralized.replace(/"/g, '""')}"` : neutralized
    }
    if (dataset === 'payments') {
      const rows = this.payments.slice(0, limit).map((p) => [
        p.id,
        p.bookingId,
        p.userId,
        p.amount,
        p.amount * 10,
        p.status,
        p.refId ?? '',
        p.createdAt
      ])
      return `\uFEFF${[
        ['id', 'bookingId', 'userId', 'amountToman', 'amountRial', 'status', 'refId', 'createdAt'],
        ...rows
      ]
        .map((r) => r.map(safeCell).join(','))
        .join('\r\n')}`
    }
    const rows = this.bookings.slice(0, limit).map((b) => [
      b.id,
      b.businessId,
      b.customerId,
      b.serviceName,
      b.price,
      b.status,
      b.paymentStatus ?? '',
      b.start,
      b.end,
      b.createdAt
    ])
    return `\uFEFF${[
      ['id', 'businessId', 'customerId', 'serviceName', 'priceToman', 'status', 'paymentStatus', 'startAt', 'endAt', 'createdAt'],
      ...rows
    ]
      .map((r) => r.map(safeCell).join(','))
      .join('\r\n')}`
  }
}
