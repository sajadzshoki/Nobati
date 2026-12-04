import { test } from '@japa/runner'
import { isDatabaseAvailable } from '#tests/helpers/db'
import { getFakeSmsProvider } from '#services/sms/sms_factory'
import AuthService from '#services/auth/auth_service'
import User from '#models/user'
import OtpChallenge from '#models/otp_challenge'
import BusinessCategory from '#models/business_category'
import Business from '#models/business'
import AdminUsersService from '#services/admin/admin_users_service'
import AdminBusinessesService from '#services/admin/admin_businesses_service'
import AdminCategoriesService from '#services/admin/admin_categories_service'
import AdminProfessionsService from '#services/admin/admin_professions_service'
import BusinessDiscoveryService from '#services/businesses/business_discovery_service'
import { newId } from '#utils/id'

const skipWithoutDb = async () => !(await isDatabaseAvailable())

async function loginPhone(phone: string) {
  getFakeSmsProvider().clear()
  await OtpChallenge.query().where('phone', phone).delete()
  const auth = new AuthService()
  const requested = await auth.requestOtp(phone, null)
  const code = getFakeSmsProvider().lastCodeFor(phone)!
  return auth.verifyOtp(phone, code, requested.requestId)
}

test.group('Wave 5 M3 — Admin HTTP RBAC (functional)', () => {
  test('all /admin endpoints reject unauthenticated requests with 401', async ({ client }) => {
    const routes = [
      '/admin/overview',
      '/admin/users',
      '/admin/businesses',
      '/admin/employees',
      '/admin/categories',
      '/admin/professions',
      '/admin/bookings',
      '/admin/services',
      '/admin/payments',
      '/admin/audit',
    ]

    for (const path of routes) {
      const res = await client.get(path)
      res.assertStatus(401)
    }
  })

  test('non-admin authenticated user receives 403 on admin endpoints', async ({ client }) => {
    const phone = `0912${Math.floor(1000000 + Math.random() * 8999999)}`
    const session = await loginPhone(phone)
    const res = await client.get('/admin/overview').bearerToken(session.accessToken)
    res.assertStatus(403)
    await User.query().where('id', session.user.id).delete()
  }).skip(skipWithoutDb, 'PostgreSQL unavailable')
})

test.group('Wave 5 M3 — Admin CRUD, guards & category visibility (DB)', () => {
  test('AdminUsersService protects self-suspension and soft-deletes other users cleanly', async ({
    assert,
  }) => {
    const svc = new AdminUsersService()
    const admin = await User.create({
      id: newId(),
      phone: `0912${Math.floor(1000000 + Math.random() * 8999999)}`,
      firstName: 'مدیر',
      lastName: 'کل',
      status: 'active',
      isSystemAdmin: true,
      adminRole: 'super_admin',
      marketingOptIn: false,
    })
    const target = await User.create({
      id: newId(),
      phone: `0913${Math.floor(1000000 + Math.random() * 8999999)}`,
      firstName: 'کاربر',
      lastName: 'هدف',
      status: 'active',
      isSystemAdmin: false,
      adminRole: null,
      marketingOptIn: false,
    })

    await assert.rejects(() => svc.setStatus(admin.id, admin.id, 'suspended'))
    await svc.setStatus(admin.id, target.id, 'suspended', 'نقض قوانین')
    const afterSuspend = await svc.get(target.id)
    assert.equal(afterSuspend.status, 'suspended')

    await svc.softDelete(admin.id, target.id)
    await target.refresh()
    assert.isNotNull(target.deletedAt)
    assert.equal(target.status, 'inactive')

    await target.delete()
    await admin.delete()
  }).skip(skipWithoutDb, 'PostgreSQL unavailable')

  test('AdminCategoriesService safe-delete blocks linked businesses and discovery hides inactive categories', async ({
    assert,
  }) => {
    const catSvc = new AdminCategoriesService()
    const profSvc = new AdminProfessionsService()
    const bizSvc = new AdminBusinessesService()
    const discovery = new BusinessDiscoveryService()

    const admin = await User.create({
      id: newId(),
      phone: `0914${Math.floor(1000000 + Math.random() * 8999999)}`,
      firstName: 'مدیر',
      lastName: 'دسته',
      status: 'active',
      isSystemAdmin: true,
      adminRole: 'super_admin',
      marketingOptIn: false,
    })

    const createdCat = await catSvc.create(admin.id, {
      name: 'دسته تست موج ۵',
      slug: `wave5-cat-${Date.now()}`,
      isActive: true,
    })

    const createdProf = await profSvc.create(admin.id, {
      name: 'حرفه تست',
      slug: `wave5-prof-${Date.now()}`,
      categoryIds: [createdCat.id],
    })
    assert.equal(createdProf.categoryIds.length, 1)

    const biz = await bizSvc.create(admin.id, {
      ownerUserId: admin.id,
      name: 'کسب‌وکار تست موج ۵',
      categoryId: createdCat.id,
      status: 'active',
    })

    // Cannot delete category linked to business
    await assert.rejects(() => catSvc.softDelete(admin.id, createdCat.id))

    // Deactivating category hides it from public BusinessDiscoveryService.listCategories()
    await catSvc.setStatus(admin.id, createdCat.id, false)
    const publicCats = await discovery.listCategories()
    assert.isFalse(publicCats.some((c) => c.id === createdCat.id))

    // Cleanup
    await Business.query().where('id', biz.id).delete()
    await profSvc.softDelete(admin.id, createdProf.id)
    await catSvc.softDelete(admin.id, createdCat.id)
    await BusinessCategory.query().where('id', createdCat.id).delete()
    await admin.delete()
  }).skip(skipWithoutDb, 'PostgreSQL unavailable')
})
