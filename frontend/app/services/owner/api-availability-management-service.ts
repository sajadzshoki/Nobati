import type { EntityId } from '~/types/common'
import type {
  AvailabilityDay,
  BusinessScheduleView,
  EmployeeScheduleSummary,
  EmployeeScheduleView,
  ScheduleInput
} from '~/types/availability'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { AvailabilityManagementService } from './availability-management-service'

/**
 * پیاده‌سازی واقعی مدیریت ساعات کاری — روی AdonisJS.
 *   GET/PUT   /owner/businesses/:id/availability
 *   GET       /owner/businesses/:id/availability/employees
 *   GET/PUT   /owner/businesses/:id/availability/employees/:employeeId
 *   DELETE    /owner/businesses/:id/availability/employees/:employeeId/override  (بازگشت به پیش‌فرض)
 */
export class ApiAvailabilityManagementService implements AvailabilityManagementService {
  constructor(private readonly http: ApiHttpClient) {}

  getBusiness(businessId: EntityId): Promise<BusinessScheduleView> {
    return this.http.request<BusinessScheduleView>(`/owner/businesses/${businessId}/availability`)
  }

  saveBusiness(businessId: EntityId, days: AvailabilityDay[]): Promise<BusinessScheduleView> {
    return this.http.request<BusinessScheduleView>(`/owner/businesses/${businessId}/availability`, {
      method: 'PUT',
      body: { days }
    })
  }

  listEmployees(businessId: EntityId): Promise<EmployeeScheduleSummary[]> {
    return this.http.request<EmployeeScheduleSummary[]>(
      `/owner/businesses/${businessId}/availability/employees`
    )
  }

  getEmployee(businessId: EntityId, employeeId: EntityId): Promise<EmployeeScheduleView> {
    return this.http.request<EmployeeScheduleView>(
      `/owner/businesses/${businessId}/availability/employees/${employeeId}`
    )
  }

  saveEmployee(
    businessId: EntityId,
    employeeId: EntityId,
    input: ScheduleInput
  ): Promise<EmployeeScheduleView> {
    return this.http.request<EmployeeScheduleView>(
      `/owner/businesses/${businessId}/availability/employees/${employeeId}`,
      { method: 'PUT', body: input }
    )
  }

  resetEmployeeToBusinessDefault(businessId: EntityId, employeeId: EntityId): Promise<EmployeeScheduleView> {
    return this.http.request<EmployeeScheduleView>(
      `/owner/businesses/${businessId}/availability/employees/${employeeId}/override`,
      { method: 'DELETE' }
    )
  }

  /** در حالت api کش محلی‌ای وجود ندارد — این ابزار فقط برای mock معنا داشت. */
  async resetLocalChanges(): Promise<void> {}
}
