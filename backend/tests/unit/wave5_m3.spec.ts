import { test } from '@japa/runner'
import AdminUsersService from '#services/admin/admin_users_service'
import AdminBusinessesService from '#services/admin/admin_businesses_service'
import AdminEmployeesService from '#services/admin/admin_employees_service'
import AdminCategoriesService from '#services/admin/admin_categories_service'
import AdminProfessionsService from '#services/admin/admin_professions_service'
import AdminBookingsService from '#services/admin/admin_bookings_service'
import AdminServicesService from '#services/admin/admin_services_service'
import AdminPaymentsService from '#services/admin/admin_payments_service'
import AdminService from '#services/admin/admin_service'
import { ADMIN_ROLES, resolveAdminRole } from '#services/admin/system_admin'
import User from '#models/user'

test.group('Wave 5 M3 — Admin services & RBAC matrix (unit)', () => {
  test('all Wave 5 admin services export expected CRUD and ops methods', ({ assert }) => {
    const users = new AdminUsersService()
    const businesses = new AdminBusinessesService()
    const employees = new AdminEmployeesService()
    const categories = new AdminCategoriesService()
    const professions = new AdminProfessionsService()
    const bookings = new AdminBookingsService()
    const services = new AdminServicesService()
    const payments = new AdminPaymentsService()
    const core = new AdminService()

    assert.isFunction(users.list)
    assert.isFunction(users.get)
    assert.isFunction(users.update)
    assert.isFunction(users.setStatus)
    assert.isFunction(users.softDelete)
    assert.isFunction(users.listActivity)

    assert.isFunction(businesses.list)
    assert.isFunction(businesses.create)
    assert.isFunction(businesses.update)
    assert.isFunction(businesses.setStatus)
    assert.isFunction(businesses.softDelete)
    assert.isFunction(businesses.getSchedules)

    assert.isFunction(employees.list)
    assert.isFunction(employees.create)
    assert.isFunction(employees.update)
    assert.isFunction(employees.assignServices)

    assert.isFunction(categories.list)
    assert.isFunction(categories.create)
    assert.isFunction(categories.reorder)
    assert.isFunction(categories.softDelete)

    assert.isFunction(professions.list)
    assert.isFunction(professions.create)
    assert.isFunction(professions.softDelete)

    assert.isFunction(bookings.list)
    assert.isFunction(bookings.get)
    assert.isFunction(bookings.cancel)
    assert.isFunction(bookings.reschedule)

    assert.isFunction(services.list)
    assert.isFunction(services.update)

    assert.isFunction(payments.list)
    assert.isFunction(core.getOverview)
    assert.isFunction(core.listAuditPaginated)
  })

  test('resolveAdminRole resolves explicit role, legacy flag, or null', ({ assert }) => {
    assert.deepEqual([...ADMIN_ROLES], ['super_admin', 'ops_support', 'finance_ops', 'moderator'])

    const finance = new User()
    finance.phone = '09120000001'
    finance.adminRole = 'finance_ops'
    finance.isSystemAdmin = true
    assert.equal(resolveAdminRole(finance), 'finance_ops')

    const legacy = new User()
    legacy.phone = '09120000002'
    legacy.adminRole = null
    legacy.isSystemAdmin = true
    assert.equal(resolveAdminRole(legacy), 'super_admin')

    const regular = new User()
    regular.phone = '09120000003'
    regular.adminRole = null
    regular.isSystemAdmin = false
    assert.isNull(resolveAdminRole(regular))
  })
})
