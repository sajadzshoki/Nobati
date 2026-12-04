import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ApiEmployeeWorkspaceService } from '../../app/services/employee/api-employee-workspace-service'
import { ApiEmployeeManagementService } from '../../app/services/owner/api-employee-management-service'
import type { ApiHttpClient } from '../../app/services/api/http-client'
import type { UserCapability } from '../../app/types/user'

function readAppFile(rel: string): string {
  return readFileSync(resolve(process.cwd(), 'app', rel), 'utf8')
}

describe('Wave 4 M2 frontend contracts (U-22, U-23)', () => {
  it('U-22: replaces all employee placeholders and exposes invite & workspace pages', () => {
    const empIndex = readAppFile('pages/employee/index.vue')
    const empSchedule = readAppFile('pages/employee/schedule.vue')
    const empBookings = readAppFile('pages/employee/bookings.vue')
    const empMore = readAppFile('pages/employee/more.vue')
    const invitesPage = readAppFile('pages/invites/index.vue')
    const ownerEmpDetail = readAppFile('pages/owner/business/[businessId]/employees/[employeeId]/index.vue')
    const profilePage = readAppFile('pages/profile/index.vue')

    for (const src of [empIndex, empSchedule, empBookings, empMore]) {
      expect(src).not.toContain('AppPlaceholderPage')
    }
    expect(empIndex).toContain('employeeWorkspace.getDashboard')
    expect(empSchedule).toContain('employeeWorkspace.getSchedule')
    expect(empBookings).toContain('employeeWorkspace.listBookings')
    expect(empMore).toContain('/invites')
    expect(invitesPage).toContain('employeeWorkspace.acceptInvite')
    expect(ownerEmpDetail).toContain('createInvite')
    expect(profilePage).toContain('/invites')
  })

  it('U-22: ApiEmployeeWorkspaceService and ApiEmployeeManagementService hit expected endpoints', async () => {
    const request = vi.fn().mockResolvedValue({ items: [], meta: { total: 0, page: 1, perPage: 20, lastPage: 1 } })
    const ws = new ApiEmployeeWorkspaceService({ request } as unknown as ApiHttpClient)

    await ws.getDashboard('emp_1')
    expect(request).toHaveBeenCalledWith('/employee/dashboard', { query: { employeeId: 'emp_1' } })

    await ws.getSchedule('emp_1')
    expect(request).toHaveBeenCalledWith('/employee/schedule', { query: { employeeId: 'emp_1' } })

    await ws.listBookings({ scope: 'today', page: 2, perPage: 10 })
    expect(request).toHaveBeenCalledWith('/employee/bookings', {
      query: { scope: 'today', page: 2, perPage: 10 }
    })

    await ws.confirmBooking('bok_1')
    expect(request).toHaveBeenCalledWith('/employee/bookings/bok_1/confirm', { method: 'POST' })

    await ws.completeBooking('bok_1')
    expect(request).toHaveBeenCalledWith('/employee/bookings/bok_1/complete', { method: 'POST' })

    await ws.markNoShowBooking('bok_1')
    expect(request).toHaveBeenCalledWith('/employee/bookings/bok_1/no-show', { method: 'POST' })

    await ws.listMyInvites()
    expect(request).toHaveBeenCalledWith('/employee-invites/mine')

    await ws.acceptInvite('tok_abc')
    expect(request).toHaveBeenCalledWith('/employee-invites/tok_abc/accept', { method: 'POST' })

    const empMgmt = new ApiEmployeeManagementService({ request } as unknown as ApiHttpClient)
    await empMgmt.listInvites('biz_1', 'emp_1')
    expect(request).toHaveBeenCalledWith('/owner/businesses/biz_1/employees/emp_1/invites')

    await empMgmt.createInvite('biz_1', 'emp_1', { phone: '09123456789' })
    expect(request).toHaveBeenCalledWith('/owner/businesses/biz_1/employees/emp_1/invites', {
      method: 'POST',
      body: { phone: '09123456789' }
    })

    await empMgmt.revokeInvite('biz_1', 'emp_1', 'inv_1')
    expect(request).toHaveBeenCalledWith('/owner/businesses/biz_1/employees/emp_1/invites/inv_1', {
      method: 'DELETE'
    })
  })

  it('U-23: UserCapability includes admin role and useUserMode filters admin out of mobile tabs', () => {
    const adminCap: UserCapability = { kind: 'admin', role: 'super_admin' }
    expect(adminCap.kind).toBe('admin')
    expect(adminCap.role).toBe('super_admin')

    const userModeSrc = readAppFile('composables/useUserMode.ts')
    expect(userModeSrc).toContain("if (cap.kind === 'admin') continue")
    expect(userModeSrc).toContain('isAdmin')
    expect(userModeSrc).toContain('adminRole')
  })
})
