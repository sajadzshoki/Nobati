import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import { isDatabaseAvailable } from '#tests/helpers/db'
import { getFakeSmsProvider } from '#services/sms/sms_factory'
import AuthService from '#services/auth/auth_service'
import OwnerService from '#services/owner/owner_service'
import EmployeeManagementService from '#services/owner/employee_management_service'
import EmployeeInviteService from '#services/owner/employee_invite_service'
import AvailabilityManagementService from '#services/owner/availability_management_service'
import BookingService from '#services/bookings/booking_service'
import AdminService from '#services/admin/admin_service'
import AuditLogger from '#services/admin/audit_logger'
import BusinessCategory from '#models/business_category'
import Service from '#models/service'
import User from '#models/user'
import OtpChallenge from '#models/otp_challenge'
import UserActivityEvent from '#models/user_activity_event'
import AdminAuditEvent from '#models/admin_audit_event'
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
  let category = await BusinessCategory.findBy('slug', 'wave4-cat')
  if (!category) {
    category = await BusinessCategory.create({
      id: newId(),
      slug: 'wave4-cat',
      name: 'آرایشگاه موج ۴',
      icon: 'sparkles',
      sortOrder: 99,
    })
  }
  return category
}

test.group('Wave 4 M2 functional checks (U-21, U-23, U-24, U-25)', (group) => {
  group.tap((t) => t.skip(skipWithoutDb, 'PostgreSQL unavailable — test not executed'))

  test('U-21: employee workspace isolates bookings by employee.userId and enforces transitions', async ({
    assert,
    client,
  }) => {
    const owner = await login('09124440001')
    const empAUser = await login('09124440002')
    const empBUser = await login('09124440003')
    const customer = await login('09124440004')

    const category = await seedCategory()
    const createdBiz = await new OwnerService().createBusiness(owner.user.id, {
      name: 'سالن موج ۴',
      categoryId: category.id,
      city: 'تهران',
      district: 'جردن',
    })
    const admin = await User.findOrFail(owner.user.id)
    admin.isSystemAdmin = true
    await admin.save()
    await new AdminService().reviewBusiness(admin.id, createdBiz.business.id, 'approve')

    await new AvailabilityManagementService().saveBusiness(
      owner.user.id,
      createdBiz.business.id,
      availabilityConfig.weekdayOrder.map((weekday) => ({
        weekday,
        enabled: true,
        intervals: [{ start: '09:00', end: '18:00' }],
      }))
    )

    const service = await Service.create({
      id: newId(),
      businessId: createdBiz.business.id,
      name: 'کوتاهی تخصصی',
      description: '',
      durationMinutes: 30,
      priceToman: 200000,
      status: 'active',
      paymentMode: 'at_venue',
      deletedAt: null,
    })

    const empSvc = new EmployeeManagementService()
    const empA = await empSvc.create(owner.user.id, createdBiz.business.id, {
      firstName: 'کارمند',
      lastName: 'الف',
      title: 'آرایشگر',
      phone: '09124440002',
      avatarUrl: null,
      status: 'active',
      serviceIds: [service.id],
    })
    const empB = await empSvc.create(owner.user.id, createdBiz.business.id, {
      firstName: 'کارمند',
      lastName: 'ب',
      title: 'آرایشگر',
      phone: '09124440003',
      avatarUrl: null,
      status: 'active',
      serviceIds: [service.id],
    })

    const invSvc = new EmployeeInviteService()
    const invA = await invSvc.createInvite(owner.user.id, createdBiz.business.id, empA.id)
    const invB = await invSvc.createInvite(owner.user.id, createdBiz.business.id, empB.id)
    await invSvc.accept(await User.findOrFail(empAUser.user.id), invA.token)
    await invSvc.accept(await User.findOrFail(empBUser.user.id), invB.token)

    const tomorrow = DateTime.now().setZone('Asia/Tehran').plus({ days: 1 }).startOf('day')
    const slotStart = tomorrow.set({ hour: 10, minute: 0 }).toUTC().toISO()!
    const slotEnd = tomorrow.set({ hour: 10, minute: 30 }).toUTC().toISO()!

    const booked = await new BookingService().create(customer.user.id, {
      businessId: createdBiz.business.id,
      serviceId: service.id,
      employeeId: empA.id,
      start: slotStart,
      end: slotEnd,
    })
    assert.isTrue(booked.success)
    if (!booked.success) return

    const aDash = await client.get('/employee/dashboard').bearerToken(empAUser.accessToken)
    assert.equal(aDash.response.status, 200)
    assert.equal(aDash.body().metrics.upcomingCount, 1)

    const aBookings = await client.get('/employee/bookings').bearerToken(empAUser.accessToken)
    assert.equal(aBookings.response.status, 200)
    assert.equal(aBookings.body().items.length, 1)

    const bBookings = await client.get('/employee/bookings').bearerToken(empBUser.accessToken)
    assert.equal(bBookings.response.status, 200)
    assert.equal(bBookings.body().items.length, 0)

    const bComplete = await client
      .post(`/employee/bookings/${booked.bookingId}/complete`)
      .bearerToken(empBUser.accessToken)
    assert.equal(bComplete.response.status, 403)

    const aComplete = await client
      .post(`/employee/bookings/${booked.bookingId}/complete`)
      .bearerToken(empAUser.accessToken)
    assert.equal(aComplete.response.status, 200)
    assert.equal(aComplete.body().status, 'completed')
  })

  test('U-23: /auth/me includes admin capability with role and enforces admin route permissions', async ({
    assert,
    client,
  }) => {
    const finSession = await login('09124440010')
    const finUser = await User.findOrFail(finSession.user.id)
    finUser.isSystemAdmin = true
    finUser.adminRole = 'finance_ops'
    await finUser.save()

    const meRes = await client.get('/auth/me').bearerToken(finSession.accessToken)
    assert.equal(meRes.response.status, 200)
    const adminCap = meRes
      .body()
      .user.capabilities.find((c: { kind: string }) => c.kind === 'admin')
    assert.deepEqual(adminCap, { kind: 'admin', role: 'finance_ops' })

    const bizListForbidden = await client
      .get('/admin/businesses')
      .bearerToken(finSession.accessToken)
    assert.equal(bizListForbidden.response.status, 403)

    const refundListAllowed = await client
      .get('/admin/payments/needs-refund')
      .bearerToken(finSession.accessToken)
    assert.equal(refundListAllowed.response.status, 200)
  })

  test('U-24: monotonic registration_seq, domain activity logging without secrets, and POST /analytics/events', async ({
    assert,
    client,
  }) => {
    const u1 = await login('09124440021')
    const u2 = await login('09124440022')
    const row1 = await User.findOrFail(u1.user.id)
    const row2 = await User.findOrFail(u2.user.id)
    assert.isBelow(Number(row1.registrationSeq), Number(row2.registrationSeq))

    const events = await UserActivityEvent.query().where('user_id', u1.user.id)
    assert.isAtLeast(events.length, 2)
    assert.isTrue(events.some((e) => e.eventType === 'user.registered'))
    assert.isTrue(events.some((e) => e.eventType === 'auth.login_succeeded'))

    const ingestRes = await client
      .post('/analytics/events')
      .bearerToken(u1.accessToken)
      .json({
        eventType: 'search.executed',
        metadata: { query: 'آرایشگاه', otp: '1234', token: 'secret' },
      })
    assert.equal(ingestRes.response.status, 201)

    const stored = await UserActivityEvent.findOrFail(ingestRes.body().id)
    assert.equal(stored.metadata.query, 'آرایشگاه')
    assert.notProperty(stored.metadata, 'otp')
    assert.notProperty(stored.metadata, 'token')
  })

  test('U-25: admin_audit_events redacts secrets and blocks UPDATE/DELETE via Postgres trigger', async ({
    assert,
  }) => {
    const adminSession = await login('09124440030')
    const recorded = await AuditLogger.record({
      actorUserId: adminSession.user.id,
      action: 'test.redaction',
      targetType: 'user',
      targetId: adminSession.user.id,
      payload: { token: 'secret-token', safe: 'visible' },
      beforeState: { password: 'old', status: 'active' },
      afterState: { status: 'suspended' },
      actorIp: '127.0.0.1',
      userAgent: 'japa-test',
      requestId: 'req-123',
    })

    assert.equal(recorded.payload.token, '[REDACTED]')
    assert.equal(recorded.beforeState?.password, '[REDACTED]')
    assert.equal(recorded.afterState?.status, 'suspended')

    await assert.rejects(
      () => db.from('admin_audit_events').where('id', recorded.id).update({ action: 'tampered' }),
      /immutable/
    )
    await assert.rejects(
      () => db.from('admin_audit_events').where('id', recorded.id).delete(),
      /immutable/
    )

    const stillThere = await AdminAuditEvent.find(recorded.id)
    assert.isNotNull(stillThere)
  })
})
