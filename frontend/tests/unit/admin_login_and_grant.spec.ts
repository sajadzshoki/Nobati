import { describe, it, expect, vi, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { devUserForPhone, setMockAdminRole } from '~/services/mocks/users'
import { MockAdminService } from '~/services/admin/mock-admin-service'
import { MockAuthService } from '~/services/auth/mock-auth-service'
import { ApiAdminService } from '~/services/admin/api-admin-service'

const FRONTEND_ROOT = path.resolve(import.meta.dirname, '../..')

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Separate /admin/login & admin access management', () => {
  it('guard.global.ts routes /admin* to /admin/login instead of default /login', () => {
    const guard = fs.readFileSync(path.join(FRONTEND_ROOT, 'app/middleware/guard.global.ts'), 'utf8')
    expect(guard).toContain("to.path === '/admin/login'")
    expect(guard).toContain("isAdminRoute ? '/admin/login' : '/login'")
    expect(fs.existsSync(path.join(FRONTEND_ROOT, 'app/pages/admin/login.vue'))).toBe(true)

    const adminLogin = fs.readFileSync(path.join(FRONTEND_ROOT, 'app/pages/admin/login.vue'), 'utf8')
    expect(adminLogin).toContain("c.kind === 'admin'")
    expect(adminLogin).toContain('await logout()')
  })

  it('MockAdminService.grantAdminByPhone creates/updates admin access and syncs devUserForPhone', async () => {
    vi.stubGlobal('tryUseNuxtApp', () => null)

    const auth = new MockAuthService('1234')
    const admin = new MockAdminService(auth)
    const created = await admin.grantAdminByPhone({
      phone: '09129998877',
      adminRole: 'ops_support',
      firstName: 'رضا',
      lastName: 'کریمی'
    })
    expect(created.phone).toBe('09129998877')
    expect(created.adminRole).toBe('ops_support')
    expect(created.isSystemAdmin).toBe(true)

    const user = devUserForPhone('09129998877')
    expect(user.capabilities).toContainEqual({ kind: 'admin', role: 'ops_support' })

    // Clean up override
    setMockAdminRole('09129998877', null)
    const revoked = devUserForPhone('09129998877')
    expect(revoked.capabilities.some((c) => c.kind === 'admin')).toBe(false)
  })

  it('ApiAdminService.grantAdminByPhone calls POST /admin/users/admin-access', async () => {
    const request = vi.fn().mockResolvedValue({ id: 'usr_1' })
    const api = new ApiAdminService({ request } as never)
    await api.grantAdminByPhone({ phone: '09129998877', adminRole: 'super_admin' })
    expect(request).toHaveBeenCalledWith('/admin/users/admin-access', {
      method: 'POST',
      body: { phone: '09129998877', adminRole: 'super_admin' }
    })
  })
})
