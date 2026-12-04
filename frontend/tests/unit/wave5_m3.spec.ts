import { describe, it, expect, vi, afterEach } from 'vitest'
import { MockAdminService } from '~/services/admin/mock-admin-service'
import { ApiAdminService } from '~/services/admin/api-admin-service'
import { MockAuthService } from '~/services/auth/mock-auth-service'
import type { ApiHttpClient } from '~/services/api/http-client'
import { DEV_PHONE_ALL, DEV_PHONE_CUSTOMER, DEV_USERS } from '~/services/mocks/users'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Wave 5 M3 — Admin services, API contracts & capability', () => {
  it('assigns admin capability only to super_admin dev user in DEV_USERS', () => {
    const saraCaps = DEV_USERS[DEV_PHONE_ALL]!.capabilities
    const negarCaps = DEV_USERS[DEV_PHONE_CUSTOMER]!.capabilities

    expect(saraCaps.some((c) => c.kind === 'admin' && c.role === 'super_admin')).toBe(true)
    expect(negarCaps.some((c) => c.kind === 'admin')).toBe(false)
  })

  it('ApiAdminService calls all expected centralized /admin/* REST endpoints', async () => {
    const request = vi.fn().mockResolvedValue({ items: [], meta: { total: 0, page: 1, perPage: 25, lastPage: 1 } })
    const api = new ApiAdminService({ request } as unknown as ApiHttpClient)

    await api.getOverview()
    expect(request).toHaveBeenCalledWith('/admin/overview')

    await api.listUsers({ page: 2, q: 'sara', status: 'active' })
    expect(request).toHaveBeenCalledWith('/admin/users', {
      query: { page: 2, q: 'sara', status: 'active' }
    })

    await api.setBusinessStatus('biz_1', 'active', 'ok')
    expect(request).toHaveBeenCalledWith('/admin/businesses/biz_1/status', {
      method: 'POST',
      body: { status: 'active', note: 'ok' }
    })

    await api.assignEmployeeServices('emp_1', ['srv_1', 'srv_2'])
    expect(request).toHaveBeenCalledWith('/admin/employees/emp_1/services', {
      method: 'PUT',
      body: { serviceIds: ['srv_1', 'srv_2'] }
    })

    await api.cancelBooking('bok_1', 'admin cancel')
    expect(request).toHaveBeenCalledWith('/admin/bookings/bok_1/cancel', {
      method: 'POST',
      body: { reason: 'admin cancel' }
    })

    await api.attemptRefund('pay_1', 'refund note')
    expect(request).toHaveBeenCalledWith('/admin/payments/pay_1/refund', {
      method: 'POST',
      body: { note: 'refund note' }
    })
  })

  it('MockAdminService supports paginated listing, filtering, CRUD, and audit logging', async () => {
    vi.stubGlobal('tryUseNuxtApp', () => null)

    const auth = new MockAuthService('11111')
    const admin = new MockAdminService(auth)

    const overview = await admin.getOverview()
    expect(overview.kpis.usersTotal).toBeGreaterThan(0)
    expect(overview.kpis.businessesTotal).toBeGreaterThan(0)

    const users = await admin.listUsers({ page: 1, perPage: 10 })
    expect(users.items.length).toBeGreaterThan(0)
    const firstUser = users.items[0]!
    const suspended = await admin.setUserStatus(firstUser.id, 'suspended', 'بررسی تست')
    expect(suspended.status).toBe('suspended')

    const cats = await admin.listCategories({ page: 1, perPage: 10 })
    expect(cats.items.length).toBeGreaterThan(0)
    const createdBiz = await admin.createBusiness({
      ownerUserId: firstUser.id,
      name: 'کلینیک تست ادمین',
      categoryId: cats.items[0]!.id,
      city: 'تهران',
      district: 'ونک',
      status: 'pending_review'
    })
    expect(createdBiz.name).toBe('کلینیک تست ادمین')
    const activated = await admin.setBusinessStatus(createdBiz.id, 'active', 'تایید شد')
    expect(activated.status).toBe('active')
    const schedules = await admin.getBusinessSchedules(createdBiz.id)
    expect(schedules.businessId).toBe(createdBiz.id)

    const createdEmp = await admin.createEmployee({
      businessId: createdBiz.id,
      firstName: 'آرش',
      lastName: 'تهرانی',
      title: 'متخصص'
    })
    expect(createdEmp.displayName).toBe('آرش تهرانی')

    const newCat = await admin.createCategory({ name: 'تست', slug: 'test-cat' })
    expect(newCat.slug).toBe('test-cat')
    const newProf = await admin.createProfession({
      name: 'تخصص تست',
      slug: 'test-prof',
      categoryIds: [newCat.id]
    })
    expect(newProf.categoryIds).toEqual([newCat.id])

    const bookings = await admin.listBookings({ page: 1, perPage: 10 })
    expect(bookings.items.length).toBeGreaterThan(0)
    const servicesList = await admin.listServices({ page: 1, perPage: 10 })
    expect(servicesList.items.length).toBeGreaterThan(0)
    const updatedSvc = await admin.updateService(servicesList.items[0]!.id, { price: 950_000 })
    expect(updatedSvc.price).toBe(950_000)

    const audit = await admin.listAudit({ page: 1, perPage: 20 })
    expect(audit.items.some((a) => a.action === 'admin.business.create')).toBe(true)
    expect(audit.items.some((a) => a.action === 'admin.user.status')).toBe(true)
  })
})
