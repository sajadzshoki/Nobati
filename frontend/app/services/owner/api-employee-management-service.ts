import type { EntityId } from '~/types/common'
import type { EmployeeInput, EmployeeStatus, ManagedEmployee } from '~/types/employee'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { EmployeeManagementService } from './employee-management-service'

/**
 * پیاده‌سازی واقعی مدیریت پرسنل — روی AdonisJS.
 *   CRUD کامل زیر `/owner/businesses/:businessId/employees`.
 *
 * عمداً `link`/`unlink` را پیاده نمی‌کند — endpoint اتصال حساب کاربری
 * پرسنل به‌صورت پیش‌فرض روی بک‌اند غیرفعال است (`EMPLOYEE_LINK_ENABLED`) و
 * جریان دعوت امن هنوز طراحی نشده؛ این متدها عمداً از قرارداد فرانت هم
 * حذف‌اند (`docs/OPEN-DECISIONS.md`).
 */
export class ApiEmployeeManagementService implements EmployeeManagementService {
  constructor(private readonly http: ApiHttpClient) {}

  list(businessId: EntityId): Promise<ManagedEmployee[]> {
    return this.http.request<ManagedEmployee[]>(`/owner/businesses/${businessId}/employees`)
  }

  get(businessId: EntityId, employeeId: EntityId): Promise<ManagedEmployee> {
    return this.http.request<ManagedEmployee>(`/owner/businesses/${businessId}/employees/${employeeId}`)
  }

  create(businessId: EntityId, input: EmployeeInput): Promise<ManagedEmployee> {
    return this.http.request<ManagedEmployee>(`/owner/businesses/${businessId}/employees`, {
      method: 'POST',
      body: input
    })
  }

  update(businessId: EntityId, employeeId: EntityId, input: EmployeeInput): Promise<ManagedEmployee> {
    return this.http.request<ManagedEmployee>(`/owner/businesses/${businessId}/employees/${employeeId}`, {
      method: 'PATCH',
      body: input
    })
  }

  setStatus(businessId: EntityId, employeeId: EntityId, status: EmployeeStatus): Promise<ManagedEmployee> {
    return this.http.request<ManagedEmployee>(
      `/owner/businesses/${businessId}/employees/${employeeId}/status`,
      { method: 'PATCH', body: { status } }
    )
  }

  assignServices(businessId: EntityId, employeeId: EntityId, serviceIds: EntityId[]): Promise<ManagedEmployee> {
    return this.http.request<ManagedEmployee>(
      `/owner/businesses/${businessId}/employees/${employeeId}/services`,
      { method: 'PUT', body: { serviceIds } }
    )
  }

  remove(businessId: EntityId, employeeId: EntityId): Promise<void> {
    return this.http.request<undefined>(`/owner/businesses/${businessId}/employees/${employeeId}`, {
      method: 'DELETE'
    })
  }

  /** در حالت api کش محلی‌ای وجود ندارد — این ابزار فقط برای mock معنا داشت. */
  async resetLocalChanges(): Promise<void> {}
}
