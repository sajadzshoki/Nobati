import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { isDatabaseAvailable } from '#tests/helpers/db'
import { getFakeSmsProvider } from '#services/sms/sms_factory'
import AuthService from '#services/auth/auth_service'
import BookingService from '#services/bookings/booking_service'
import OwnerService from '#services/owner/owner_service'
import EmployeeManagementService from '#services/owner/employee_management_service'
import EmployeeInviteService from '#services/owner/employee_invite_service'
import AvailabilityManagementService from '#services/owner/availability_management_service'
import BusinessDiscoveryService from '#services/businesses/business_discovery_service'
import BusinessCategory from '#models/business_category'
import Business from '#models/business'
import BusinessMember from '#models/business_member'
import BusinessAvailability from '#models/business_availability'
import Service from '#models/service'
import Employee from '#models/employee'
import OtpChallenge from '#models/otp_challenge'
import availabilityConfig from '#config/availability'
import { newId } from '#utils/id'

const skipWithoutDb = async () => !(await isDatabaseAvailable())

async function login(phone: string) {
  getFakeSmsProvider().clear()
  await OtpChallenge.query().where('phone', phone).delete()
  const auth = new AuthService()
  const requested = await auth.requestOtp(phone, null)
  const code = getFakeSmsProvider().lastCodeFor(phone)!
  return auth.verifyOtp(phone, code, requested.requestId)
}

async function seedCategory() {
  let category = await BusinessCategory.findBy('slug', 'wave3-cat')
  if (!category) {
    category = await BusinessCategory.create({
      id: newId(),
      slug: 'wave3-cat',
      name: 'آرایشگاه موج ۳',
      icon: 'sparkles',
      sortOrder: 98,
    })
  }
  return category
}

test.group('Wave 3 M1 functional checks (U-12..U-20)', (group) => {
  group.tap((t) => t.skip(skipWithoutDb, 'PostgreSQL unavailable — test not executed'))

  test('U-12: DELETE /users/me blocks with owned business/active booking and succeeds when clear', async ({
    assert,
    client,
  }) => {
    const owner = await login('09123330001')
    const category = await seedCategory()
    const created = await new OwnerService().createBusiness(owner.user.id, {
      name: 'سالن حذف تست',
      categoryId: category.id,
      city: 'تهران',
      district: 'ونک',
    })

    const blocked = await client.delete('/users/me').bearerToken(owner.accessToken)
    assert.equal(blocked.response.status, 409)
    assert.equal(blocked.body().error?.code, 'ACTIVE_BUSINESS_OWNED')

    const plainUser = await login('09123330002')
    const deleted = await client.delete('/users/me').bearerToken(plainUser.accessToken)
    assert.equal(deleted.response.status, 200)
    assert.isTrue(deleted.body().deleted)

    const meAfter = await client.get('/auth/me').bearerToken(plainUser.accessToken)
    assert.equal(meAfter.response.status, 401)

    // Cleanup owner biz soft-delete so test DB remains tidy
    await Business.query()
      .where('id', created.business.id)
      .update({ deleted_at: DateTime.now().toSQL() })
  })

  test('U-14: AvailabilityManagementService preserves row id on update', async ({ assert }) => {
    const owner = await login('09123330003')
    const category = await seedCategory()
    const created = await new OwnerService().createBusiness(owner.user.id, {
      name: 'سالن برنامه کاری',
      categoryId: category.id,
    })
    const svc = new AvailabilityManagementService()
    const days = availabilityConfig.weekdayOrder.map((weekday) => ({
      weekday,
      enabled: weekday !== 'friday',
      intervals: weekday === 'friday' ? [] : [{ start: '09:00', end: '17:00' }],
    }))
    await svc.saveBusiness(owner.user.id, created.business.id, days)
    const firstRow = await BusinessAvailability.query()
      .where('business_id', created.business.id)
      .firstOrFail()

    await svc.saveBusiness(owner.user.id, created.business.id, days)
    const secondRow = await BusinessAvailability.query()
      .where('business_id', created.business.id)
      .firstOrFail()
    assert.equal(firstRow.id, secondRow.id)
  })

  test('U-15 & U-16 & U-20: owner PATCH business, booking lifecycle, and business_members sync', async ({
    assert,
    client,
  }) => {
    const owner = await login('09123330004')
    const staff = await login('09123330005')
    const customer = await login('09123330006')
    const category = await seedCategory()

    const created = await new OwnerService().createBusiness(owner.user.id, {
      name: 'کلینیک ویرایش',
      categoryId: category.id,
      city: 'تهران',
    })
    const ownerMember = await BusinessMember.query()
      .where('business_id', created.business.id)
      .where('user_id', owner.user.id)
      .first()
    assert.equal(ownerMember?.role, 'owner')

    const patched = await client
      .patch(`/owner/businesses/${created.business.id}`)
      .bearerToken(owner.accessToken)
      .json({ name: 'کلینیک ویرایش‌شده', paymentMode: 'at_venue', concurrentCapacity: 2 })
    assert.equal(patched.response.status, 200)
    assert.equal(patched.body().business.name, 'کلینیک ویرایش‌شده')
    assert.equal(patched.body().business.paymentMode, 'at_venue')

    // Activate business & create service + availability + employee invite
    await Business.query().where('id', created.business.id).update({ status: 'active' })
    const service = await Service.create({
      id: newId(),
      businessId: created.business.id,
      name: 'اصلاح',
      description: null,
      priceToman: 120_000,
      durationMinutes: 30,
      status: 'active',
      paymentMode: 'inherit',
      deletedAt: null,
    })
    const empSvc = new EmployeeManagementService()
    const employee = await empSvc.create(owner.user.id, created.business.id, {
      firstName: 'سارا',
      lastName: 'نوری',
      title: 'آرایشگر',
      phone: staff.user.phone,
      avatarUrl: null,
      status: 'active',
      serviceIds: [service.id],
    })

    const inviteSvc = new EmployeeInviteService()
    const invite = await inviteSvc.createInvite(owner.user.id, created.business.id, employee.id, {
      phone: staff.user.phone,
    })
    await inviteSvc.accept(staff.user as never, invite.token)
    const empMember = await BusinessMember.query()
      .where('business_id', created.business.id)
      .where('user_id', staff.user.id)
      .first()
    assert.equal(empMember?.role, 'employee')

    await empSvc.unlinkAccount(owner.user.id, created.business.id, employee.id)
    const empMemberAfter = await BusinessMember.query()
      .where('business_id', created.business.id)
      .where('employee_id', employee.id)
      .first()
    assert.isNull(empMemberAfter)

    // Schedule + booking + owner complete
    const days = availabilityConfig.weekdayOrder.map((weekday) => ({
      weekday,
      enabled: true,
      intervals: [{ start: '09:00', end: '18:00' }],
    }))
    await new AvailabilityManagementService().saveBusiness(owner.user.id, created.business.id, days)

    const tomorrow = DateTime.now().setZone('Asia/Tehran').plus({ days: 1 }).set({
      hour: 10,
      minute: 0,
      second: 0,
      millisecond: 0,
    })
    const bookingRes = await new BookingService().create(customer.user.id, {
      businessId: created.business.id,
      serviceId: service.id,
      employeeId: employee.id,
      start: tomorrow.toISO()!,
      end: tomorrow.plus({ minutes: 30 }).toISO()!,
      price: service.priceToman,
    })
    assert.isTrue(bookingRes.success)
    const bookingId = (bookingRes as { bookingId: string }).bookingId

    // Check unassigned employee rejected (U-13)
    const unassignedEmp = await Employee.create({
      id: newId(),
      businessId: created.business.id,
      userId: null,
      firstName: 'علی',
      lastName: 'رضایی',
      title: null,
      phone: null,
      avatarUrl: null,
      status: 'active',
      deletedAt: null,
    })
    const badBooking = await new BookingService().create(customer.user.id, {
      businessId: created.business.id,
      serviceId: service.id,
      employeeId: unassignedEmp.id,
      start: tomorrow.plus({ hours: 1 }).toISO()!,
      end: tomorrow.plus({ hours: 1, minutes: 30 }).toISO()!,
      price: service.priceToman,
    })
    assert.isFalse(badBooking.success)

    const ownerBookings = await client
      .get(`/owner/businesses/${created.business.id}/bookings`)
      .bearerToken(owner.accessToken)
    assert.equal(ownerBookings.response.status, 200)
    assert.isAtLeast(ownerBookings.body().items.length, 1)

    const completed = await client
      .post(`/owner/businesses/${created.business.id}/bookings/${bookingId}/complete`)
      .bearerToken(owner.accessToken)
    assert.equal(completed.response.status, 200)
    assert.equal(completed.body().status, 'completed')

    // U-18: list with minRating & sort
    const discovery = await new BusinessDiscoveryService().list({ minRating: 4, sort: 'rating' })
    assert.isArray(discovery.items)
  })
})
