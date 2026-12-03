import type { EntityId } from '~/types/common'
import type { ApiHttpClient } from '~/services/api/http-client'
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
import type { AdminService } from './admin-service'

function cleanQuery(obj?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!obj) return undefined
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null && v !== '') out[k] = v
  }
  return Object.keys(out).length ? out : undefined
}

export class ApiAdminService implements AdminService {
  constructor(private readonly http: ApiHttpClient) {}

  getOverview(): Promise<AdminOverview> {
    return this.http.request<AdminOverview>('/admin/overview')
  }

  listUsers(query?: Parameters<AdminService['listUsers']>[0]): Promise<AdminPaginated<AdminUserItem>> {
    return this.http.request<AdminPaginated<AdminUserItem>>('/admin/users', {
      query: cleanQuery(query)
    })
  }

  getUser(id: EntityId): Promise<AdminUserDetail> {
    return this.http.request<AdminUserDetail>(`/admin/users/${id}`)
  }

  updateUser(id: EntityId, input: Parameters<AdminService['updateUser']>[1]): Promise<AdminUserItem> {
    return this.http.request<AdminUserItem>(`/admin/users/${id}`, { method: 'PATCH', body: input })
  }

  grantAdminByPhone(input: Parameters<AdminService['grantAdminByPhone']>[0]): Promise<AdminUserItem> {
    return this.http.request<AdminUserItem>('/admin/users/admin-access', {
      method: 'POST',
      body: input
    })
  }

  setUserStatus(id: EntityId, status: AdminUserStatus, reason?: string): Promise<AdminUserDetail> {
    return this.http.request<AdminUserDetail>(`/admin/users/${id}/status`, {
      method: 'POST',
      body: { status, ...(reason ? { reason } : {}) }
    })
  }

  deleteUser(id: EntityId): Promise<{ deleted: true; id: EntityId }> {
    return this.http.request<{ deleted: true; id: EntityId }>(`/admin/users/${id}`, {
      method: 'DELETE'
    })
  }

  listUserActivity(
    id: EntityId,
    query?: Parameters<AdminService['listUserActivity']>[1]
  ): Promise<AdminPaginated<AdminUserActivityItem>> {
    return this.http.request<AdminPaginated<AdminUserActivityItem>>(`/admin/users/${id}/activity`, {
      query: cleanQuery(query)
    })
  }

  listUserBookings(
    id: EntityId,
    query?: Parameters<AdminService['listUserBookings']>[1]
  ): Promise<AdminPaginated<Record<string, unknown>>> {
    return this.http.request<AdminPaginated<Record<string, unknown>>>(`/admin/users/${id}/bookings`, {
      query: cleanQuery(query)
    })
  }

  listUserPayments(
    id: EntityId,
    query?: Parameters<AdminService['listUserPayments']>[1]
  ): Promise<AdminPaginated<Record<string, unknown>>> {
    return this.http.request<AdminPaginated<Record<string, unknown>>>(`/admin/users/${id}/payments`, {
      query: cleanQuery(query)
    })
  }

  listBusinesses(
    query?: Parameters<AdminService['listBusinesses']>[0]
  ): Promise<AdminPaginated<AdminBusinessItem>> {
    return this.http.request<AdminPaginated<AdminBusinessItem>>('/admin/businesses', {
      query: cleanQuery(query)
    })
  }

  createBusiness(input: Parameters<AdminService['createBusiness']>[0]): Promise<AdminBusinessDetail> {
    return this.http.request<AdminBusinessDetail>('/admin/businesses', {
      method: 'POST',
      body: input
    })
  }

  getBusiness(id: EntityId): Promise<AdminBusinessDetail> {
    return this.http.request<AdminBusinessDetail>(`/admin/businesses/${id}`)
  }

  updateBusiness(
    id: EntityId,
    input: Parameters<AdminService['updateBusiness']>[1]
  ): Promise<AdminBusinessDetail> {
    return this.http.request<AdminBusinessDetail>(`/admin/businesses/${id}`, {
      method: 'PATCH',
      body: input
    })
  }

  setBusinessStatus(
    id: EntityId,
    status: BusinessStatus,
    note?: string
  ): Promise<AdminBusinessDetail> {
    return this.http.request<AdminBusinessDetail>(`/admin/businesses/${id}/status`, {
      method: 'POST',
      body: { status, ...(note ? { note } : {}) }
    })
  }

  deleteBusiness(id: EntityId): Promise<{ deleted: true; id: EntityId }> {
    return this.http.request<{ deleted: true; id: EntityId }>(`/admin/businesses/${id}`, {
      method: 'DELETE'
    })
  }

  listBusinessEmployees(
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ): Promise<AdminPaginated<AdminEmployeeItem>> {
    return this.http.request<AdminPaginated<AdminEmployeeItem>>(`/admin/businesses/${id}/employees`, {
      query: cleanQuery(query)
    })
  }

  listBusinessServices(
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ): Promise<AdminPaginated<AdminServiceItem>> {
    return this.http.request<AdminPaginated<AdminServiceItem>>(`/admin/businesses/${id}/services`, {
      query: cleanQuery(query)
    })
  }

  getBusinessSchedules(id: EntityId): Promise<AdminBusinessScheduleView> {
    return this.http.request<AdminBusinessScheduleView>(`/admin/businesses/${id}/schedules`)
  }

  listBusinessBookings(
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ): Promise<AdminPaginated<Record<string, unknown>>> {
    return this.http.request<AdminPaginated<Record<string, unknown>>>(
      `/admin/businesses/${id}/bookings`,
      { query: cleanQuery(query) }
    )
  }

  listBusinessActivity(
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ): Promise<AdminPaginated<AdminAuditItem>> {
    return this.http.request<AdminPaginated<AdminAuditItem>>(`/admin/businesses/${id}/activity`, {
      query: cleanQuery(query)
    })
  }

  listEmployees(
    query?: Parameters<AdminService['listEmployees']>[0]
  ): Promise<AdminPaginated<AdminEmployeeItem>> {
    return this.http.request<AdminPaginated<AdminEmployeeItem>>('/admin/employees', {
      query: cleanQuery(query)
    })
  }

  createEmployee(input: Parameters<AdminService['createEmployee']>[0]): Promise<AdminEmployeeDetail> {
    return this.http.request<AdminEmployeeDetail>('/admin/employees', {
      method: 'POST',
      body: input
    })
  }

  getEmployee(id: EntityId): Promise<AdminEmployeeDetail> {
    return this.http.request<AdminEmployeeDetail>(`/admin/employees/${id}`)
  }

  updateEmployee(
    id: EntityId,
    input: Parameters<AdminService['updateEmployee']>[1]
  ): Promise<AdminEmployeeDetail> {
    return this.http.request<AdminEmployeeDetail>(`/admin/employees/${id}`, {
      method: 'PATCH',
      body: input
    })
  }

  setEmployeeStatus(id: EntityId, status: EmployeeStatus): Promise<AdminEmployeeDetail> {
    return this.http.request<AdminEmployeeDetail>(`/admin/employees/${id}/status`, {
      method: 'POST',
      body: { status }
    })
  }

  assignEmployeeServices(id: EntityId, serviceIds: EntityId[]): Promise<AdminEmployeeDetail> {
    return this.http.request<AdminEmployeeDetail>(`/admin/employees/${id}/services`, {
      method: 'PUT',
      body: { serviceIds }
    })
  }

  listEmployeeBookings(
    id: EntityId,
    query?: { page?: number; perPage?: number }
  ): Promise<AdminPaginated<Record<string, unknown>>> {
    return this.http.request<AdminPaginated<Record<string, unknown>>>(
      `/admin/employees/${id}/bookings`,
      { query: cleanQuery(query) }
    )
  }

  listCategories(
    query?: Parameters<AdminService['listCategories']>[0]
  ): Promise<AdminPaginated<AdminCategoryItem>> {
    return this.http.request<AdminPaginated<AdminCategoryItem>>('/admin/categories', {
      query: cleanQuery(query)
    })
  }

  createCategory(input: Parameters<AdminService['createCategory']>[0]): Promise<AdminCategoryItem> {
    return this.http.request<AdminCategoryItem>('/admin/categories', {
      method: 'POST',
      body: input
    })
  }

  updateCategory(
    id: EntityId,
    input: Parameters<AdminService['updateCategory']>[1]
  ): Promise<AdminCategoryItem> {
    return this.http.request<AdminCategoryItem>(`/admin/categories/${id}`, {
      method: 'PATCH',
      body: input
    })
  }

  deleteCategory(id: EntityId): Promise<{ deleted: true; id: EntityId }> {
    return this.http.request<{ deleted: true; id: EntityId }>(`/admin/categories/${id}`, {
      method: 'DELETE'
    })
  }

  listProfessions(
    query?: Parameters<AdminService['listProfessions']>[0]
  ): Promise<AdminPaginated<AdminProfessionItem>> {
    return this.http.request<AdminPaginated<AdminProfessionItem>>('/admin/professions', {
      query: cleanQuery(query)
    })
  }

  createProfession(
    input: Parameters<AdminService['createProfession']>[0]
  ): Promise<AdminProfessionItem> {
    return this.http.request<AdminProfessionItem>('/admin/professions', {
      method: 'POST',
      body: input
    })
  }

  updateProfession(
    id: EntityId,
    input: Parameters<AdminService['updateProfession']>[1]
  ): Promise<AdminProfessionItem> {
    return this.http.request<AdminProfessionItem>(`/admin/professions/${id}`, {
      method: 'PATCH',
      body: input
    })
  }

  deleteProfession(id: EntityId): Promise<{ deleted: true; id: EntityId }> {
    return this.http.request<{ deleted: true; id: EntityId }>(`/admin/professions/${id}`, {
      method: 'DELETE'
    })
  }

  listBookings(
    query?: Parameters<AdminService['listBookings']>[0]
  ): Promise<AdminPaginated<AdminBookingItem>> {
    return this.http.request<AdminPaginated<AdminBookingItem>>('/admin/bookings', {
      query: cleanQuery(query)
    })
  }

  getBooking(id: EntityId): Promise<AdminBookingDetail> {
    return this.http.request<AdminBookingDetail>(`/admin/bookings/${id}`)
  }

  cancelBooking(id: EntityId, reason?: string): Promise<AdminBookingDetail> {
    return this.http.request<AdminBookingDetail>(`/admin/bookings/${id}/cancel`, {
      method: 'POST',
      body: reason ? { reason } : {}
    })
  }

  rescheduleBooking(id: EntityId, start: string, end: string): Promise<AdminBookingDetail> {
    return this.http.request<AdminBookingDetail>(`/admin/bookings/${id}/reschedule`, {
      method: 'POST',
      body: { start, end }
    })
  }

  listServices(
    query?: Parameters<AdminService['listServices']>[0]
  ): Promise<AdminPaginated<AdminServiceItem>> {
    return this.http.request<AdminPaginated<AdminServiceItem>>('/admin/services', {
      query: cleanQuery(query)
    })
  }

  updateService(
    id: EntityId,
    input: Parameters<AdminService['updateService']>[1]
  ): Promise<AdminServiceItem> {
    return this.http.request<AdminServiceItem>(`/admin/services/${id}`, {
      method: 'PATCH',
      body: input
    })
  }

  listPayments(
    query?: Parameters<AdminService['listPayments']>[0]
  ): Promise<AdminPaginated<AdminPaymentItem>> {
    return this.http.request<AdminPaginated<AdminPaymentItem>>('/admin/payments', {
      query: cleanQuery(query)
    })
  }

  getPayment(id: EntityId): Promise<AdminPaymentOpsDetail> {
    return this.http.request<AdminPaymentOpsDetail>(`/admin/payments/${id}`)
  }

  attemptRefund(id: EntityId, note?: string): Promise<AdminPaymentOpsDetail> {
    return this.http.request<AdminPaymentOpsDetail>(`/admin/payments/${id}/refund`, {
      method: 'POST',
      body: note ? { note } : {}
    })
  }

  addPaymentNote(id: EntityId, note: string): Promise<AdminPaymentOpsDetail> {
    return this.http.request<AdminPaymentOpsDetail>(`/admin/payments/${id}/notes`, {
      method: 'POST',
      body: { note }
    })
  }

  listAudit(
    query?: Parameters<AdminService['listAudit']>[0]
  ): Promise<AdminPaginated<AdminAuditItem>> {
    return this.http.request<AdminPaginated<AdminAuditItem>>('/admin/audit', {
      query: cleanQuery({ page: 1, ...query })
    })
  }

  // Wave 6 (M4)
  previewSegment(
    ruleSpec: Parameters<AdminService['previewSegment']>[0],
    sampleLimit = 10
  ): Promise<AdminSegmentPreview> {
    return this.http.request<AdminSegmentPreview>('/admin/segments/preview', {
      method: 'POST',
      body: { ruleSpec, sampleLimit }
    })
  }

  listCampaigns(
    query?: Parameters<AdminService['listCampaigns']>[0]
  ): Promise<AdminPaginated<AdminCampaignItem>> {
    return this.http.request<AdminPaginated<AdminCampaignItem>>('/admin/campaigns', {
      query: cleanQuery(query)
    })
  }

  createCampaign(input: Parameters<AdminService['createCampaign']>[0]): Promise<AdminCampaignItem> {
    return this.http.request<AdminCampaignItem>('/admin/campaigns', {
      method: 'POST',
      body: input
    })
  }

  dryRunCampaign(
    id: EntityId
  ): Promise<{ campaign: AdminCampaignItem; preview: AdminSegmentPreview }> {
    return this.http.request<{ campaign: AdminCampaignItem; preview: AdminSegmentPreview }>(
      `/admin/campaigns/${id}/dry-run`,
      { method: 'POST' }
    )
  }

  executeCampaign(id: EntityId): Promise<{ campaign: AdminCampaignItem; sentCount: number }> {
    return this.http.request<{ campaign: AdminCampaignItem; sentCount: number }>(
      `/admin/campaigns/${id}/execute`,
      { method: 'POST' }
    )
  }

  listPackages(
    query?: Parameters<AdminService['listPackages']>[0]
  ): Promise<AdminPaginated<AdminPackageItem>> {
    return this.http.request<AdminPaginated<AdminPackageItem>>('/admin/packages', {
      query: cleanQuery(query)
    })
  }

  createPackage(input: Parameters<AdminService['createPackage']>[0]): Promise<AdminPackageItem> {
    return this.http.request<AdminPackageItem>('/admin/packages', {
      method: 'POST',
      body: input
    })
  }

  deletePackage(id: EntityId): Promise<{ deleted: true; id: EntityId }> {
    return this.http.request<{ deleted: true; id: EntityId }>(`/admin/packages/${id}`, {
      method: 'DELETE'
    })
  }

  grantPackage(id: EntityId, userId: EntityId): Promise<{ id: EntityId }> {
    return this.http.request<{ id: EntityId }>(`/admin/packages/${id}/grant`, {
      method: 'POST',
      body: { userId }
    })
  }

  listDiscounts(
    query?: Parameters<AdminService['listDiscounts']>[0]
  ): Promise<AdminPaginated<AdminDiscountItem>> {
    return this.http.request<AdminPaginated<AdminDiscountItem>>('/admin/discounts', {
      query: cleanQuery(query)
    })
  }

  createDiscount(input: Parameters<AdminService['createDiscount']>[0]): Promise<AdminDiscountItem> {
    return this.http.request<AdminDiscountItem>('/admin/discounts', {
      method: 'POST',
      body: input
    })
  }

  updateDiscount(
    id: EntityId,
    input: Parameters<AdminService['updateDiscount']>[1]
  ): Promise<AdminDiscountItem> {
    return this.http.request<AdminDiscountItem>(`/admin/discounts/${id}`, {
      method: 'PATCH',
      body: input
    })
  }

  deleteDiscount(id: EntityId): Promise<{ deleted: true; id: EntityId }> {
    return this.http.request<{ deleted: true; id: EntityId }>(`/admin/discounts/${id}`, {
      method: 'DELETE'
    })
  }

  broadcastNotification(
    input: Parameters<AdminService['broadcastNotification']>[0]
  ): Promise<{ sentCount: number }> {
    return this.http.request<{ sentCount: number }>('/admin/notifications/broadcast', {
      method: 'POST',
      body: input
    })
  }

  listReviews(
    query?: Parameters<AdminService['listReviews']>[0]
  ): Promise<AdminPaginated<AdminReviewItem>> {
    return this.http.request<AdminPaginated<AdminReviewItem>>('/admin/reviews', {
      query: cleanQuery(query)
    })
  }

  moderateReview(id: EntityId, decision: 'approved' | 'rejected'): Promise<AdminReviewItem> {
    return this.http.request<AdminReviewItem>(`/admin/reviews/${id}/moderate`, {
      method: 'POST',
      body: { decision }
    })
  }

  listSupportTickets(
    query?: Parameters<AdminService['listSupportTickets']>[0]
  ): Promise<AdminPaginated<AdminSupportTicketItem>> {
    return this.http.request<AdminPaginated<AdminSupportTicketItem>>('/admin/support', {
      query: cleanQuery(query)
    })
  }

  replySupportTicket(
    id: EntityId,
    input: Parameters<AdminService['replySupportTicket']>[1]
  ): Promise<AdminSupportTicketItem> {
    return this.http.request<AdminSupportTicketItem>(`/admin/support/${id}/reply`, {
      method: 'POST',
      body: input
    })
  }

  listBanners(): Promise<AdminBannerItem[]> {
    return this.http.request<AdminBannerItem[]>('/admin/banners')
  }

  createBanner(input: Parameters<AdminService['createBanner']>[0]): Promise<AdminBannerItem> {
    return this.http.request<AdminBannerItem>('/admin/banners', {
      method: 'POST',
      body: input
    })
  }

  updateBanner(
    id: EntityId,
    input: Parameters<AdminService['updateBanner']>[1]
  ): Promise<AdminBannerItem> {
    return this.http.request<AdminBannerItem>(`/admin/banners/${id}`, {
      method: 'PATCH',
      body: input
    })
  }

  deleteBanner(id: EntityId): Promise<{ deleted: true; id: EntityId }> {
    return this.http.request<{ deleted: true; id: EntityId }>(`/admin/banners/${id}`, {
      method: 'DELETE'
    })
  }

  listSettings(): Promise<AdminPlatformSettingItem[]> {
    return this.http.request<AdminPlatformSettingItem[]>('/admin/settings')
  }

  upsertSetting(
    input: Parameters<AdminService['upsertSetting']>[0]
  ): Promise<AdminPlatformSettingItem> {
    return this.http.request<AdminPlatformSettingItem>('/admin/settings', {
      method: 'PUT',
      body: input
    })
  }

  getReportsSummary(): Promise<AdminReportsSummary> {
    return this.http.request<AdminReportsSummary>('/admin/reports/summary')
  }

  exportReportsCsv(dataset: 'bookings' | 'payments', limit = 1000): Promise<string> {
    return this.http.request<string>('/admin/reports/export', {
      query: { dataset, limit },
      headers: { Accept: 'text/csv, text/plain' }
    })
  }
}
