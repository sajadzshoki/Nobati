import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { isDatabaseAvailable } from '#tests/helpers/db'
import { getFakeSmsProvider } from '#services/sms/sms_factory'
import AuthService from '#services/auth/auth_service'
import BookingService from '#services/bookings/booking_service'
import PaymentService, {
  getPaymentGateway,
  FakeZarinpalGateway,
} from '#services/payments/payment_service'
import AdminService from '#services/admin/admin_service'
import EmployeeInviteService from '#services/owner/employee_invite_service'
import EmployeeManagementService from '#services/owner/employee_management_service'
import BusinessDiscoveryService from '#services/businesses/business_discovery_service'
import BusinessCategory from '#models/business_category'
import Business from '#models/business'
import Service from '#models/service'
import BusinessAvailability from '#models/business_availability'
import Booking from '#models/booking'
import OtpChallenge from '#models/otp_challenge'
import User from '#models/user'
import { newId } from '#utils/id'
import bookingConfig from '#config/booking'

const skipWithoutDb = async () => !(await isDatabaseAvailable())

async function login(phone: string) {
  getFakeSmsProvider().clear()
  await OtpChallenge.query().where('phone', phone).delete()
  const auth = new AuthService()
  const requested = await auth.requestOtp(phone, null)
  const code = getFakeSmsProvider().lastCodeFor(phone)!
  return auth.verifyOtp(phone, code, requested.requestId)
}

async function seedBusiness(
  ownerId: string,
  opts?: {
    status?: 'active' | 'pending_review'
    lat?: string
    lng?: string
    cancelMin?: number | null
  }
) {
  let category = await BusinessCategory.findBy('slug', 'test-cat')
  if (!category) {
    category = await BusinessCategory.create({
      id: newId(),
      slug: 'test-cat',
      name: 'تست',
      icon: 'sparkles',
      sortOrder: 99,
    })
  }
  const business = await Business.create({
    id: newId(),
    slug: `biz-${newId().toLowerCase()}`,
    name: 'کسب‌وکار تست',
    categoryId: category.id,
    description: 'تست',
    phone: null,
    city: 'تهران',
    district: 'مرکز',
    street: null,
    geoLat: opts?.lat ?? null,
    geoLng: opts?.lng ?? null,
    coverImageUrl: null,
    logoUrl: null,
    gallery: [],
    ratingAverage: '0',
    ratingCount: 0,
    isVerified: false,
    status: opts?.status ?? 'active',
    ownerUserId: ownerId,
    timezone: 'Asia/Tehran',
    concurrentCapacity: 1,
    paymentMode: 'online_zarinpal',
    cancelMinMinutesBeforeStart: opts?.cancelMin === undefined ? 120 : opts.cancelMin,
    isFeatured: false,
    isPopular: false,
    deletedAt: null,
  })
  const service = await Service.create({
    id: newId(),
    businessId: business.id,
    name: 'خدمت تست',
    description: null,
    priceToman: 100_000,
    durationMinutes: 60,
    status: 'active',
    paymentMode: 'inherit',
    deletedAt: null,
  })
  const days = ['saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday'].map(
    (weekday) => ({
      weekday,
      enabled: weekday !== 'friday',
      intervals: weekday === 'friday' ? [] : [{ start: '09:00', end: '18:00' }],
    })
  )
  await BusinessAvailability.create({
    id: newId(),
    businessId: business.id,
    timezone: 'Asia/Tehran',
    days,
  })
  return { business, service }
}

function nextOpenSlot(durationMinutes = 60) {
  let day = DateTime.now().setZone('Asia/Tehran').plus({ days: 1 }).startOf('day')
  while (day.weekday === 5) {
    day = day.plus({ days: 1 })
  }
  const start = day.set({ hour: 10, minute: 0 })
  return {
    start: start.toUTC().toISO()!,
    end: start.plus({ minutes: durationMinutes }).toUTC().toISO()!,
  }
}

test.group('admin / invites / nearby / cancel policy', (group) => {
  group.tap((t) => t.skip(skipWithoutDb, 'PostgreSQL is required'))

  test('nearby without lat/lng returns empty list (no fake distance)', async ({ assert }) => {
    const owner = await login('09120001001')
    await seedBusiness(owner.user.id, { lat: '35.75', lng: '51.41' })
    const list = await new BusinessDiscoveryService().listNearby({})
    assert.lengthOf(list, 0)
  })

  test('nearby with coords returns haversine distanceKm', async ({ assert }) => {
    const owner = await login('09120001002')
    await seedBusiness(owner.user.id, { lat: '35.7575', lng: '51.4095' })
    const list = await new BusinessDiscoveryService().listNearby({
      lat: 35.7575,
      lng: 51.4095,
    })
    assert.isAtLeast(list.length, 1)
    assert.isNumber(list[0].distanceKm)
    assert.isTrue(list[0].distanceKm >= 0)
  })

  test('pending_review business is hidden from public discovery', async ({ assert }) => {
    const owner = await login('09120001003')
    const { business } = await seedBusiness(owner.user.id, { status: 'pending_review' })
    const discovered = await new BusinessDiscoveryService().getById(business.id)
    assert.isNull(discovered)
    const services = await new BusinessDiscoveryService().listServices(business.id)
    assert.lengthOf(services, 0)
  })

  test('system admin can approve pending_review with audit trail', async ({ assert }) => {
    const owner = await login('09120001004')
    const { business } = await seedBusiness(owner.user.id, { status: 'pending_review' })
    const adminSession = await login('09120001999')
    const admin = await User.findOrFail(adminSession.user.id)
    admin.isSystemAdmin = true
    await admin.save()

    const reviewed = await new AdminService().reviewBusiness(admin.id, business.id, 'approve', 'ok')
    assert.equal(reviewed.status, 'active')
    const audit = await new AdminService().listAudit('business', business.id)
    assert.isAtLeast(audit.length, 1)
    assert.equal(audit[0].action, 'business.approve')
  })

  test('employee invite is single-use, phone-bound, and expireable', async ({ assert }) => {
    const owner = await login('09120001005')
    const { business } = await seedBusiness(owner.user.id)
    const employee = await new EmployeeManagementService().create(owner.user.id, business.id, {
      firstName: 'مینا',
      lastName: 'کارمند',
      title: null,
      phone: '09120001006',
      avatarUrl: null,
      status: 'active',
      serviceIds: [],
    })

    const invite = await new EmployeeInviteService().createInvite(
      owner.user.id,
      business.id,
      employee.id,
      { phone: '09120001006', expiresInHours: 2 }
    )
    assert.equal(invite.status, 'pending')

    await login('09120001007')
    const wrongUser = await User.findByOrFail('phone', '09120001007')
    await assert.rejects(() => new EmployeeInviteService().accept(wrongUser, invite.token))

    await login('09120001006')
    const invitee = await User.findByOrFail('phone', '09120001006')
    const accepted = await new EmployeeInviteService().accept(invitee, invite.token)
    assert.isTrue(accepted.linked)

    await assert.rejects(() => new EmployeeInviteService().accept(invitee, invite.token))
  })

  test('cancel policy: default 120 minutes; per-business override applies', async ({ assert }) => {
    assert.equal(bookingConfig.cancelMinMinutesBeforeStart, 120)
    const owner = await login('09120001008')
    const customer = await login('09120001009')
    const { business: tight } = await seedBusiness(owner.user.id, { cancelMin: 60 })
    const { business: loose } = await seedBusiness(owner.user.id, { cancelMin: null })

    const startSoon = DateTime.now().plus({ minutes: 90 })

    const looseService = await Service.query().where('business_id', loose.id).firstOrFail()
    const blocked = await Booking.create({
      id: newId(),
      customerId: customer.user.id,
      businessId: loose.id,
      serviceId: looseService.id,
      employeeId: null,
      resourceKey: 'business',
      startAt: startSoon,
      endAt: startSoon.plus({ minutes: 60 }),
      status: 'confirmed',
      paymentStatus: 'paid',
      priceToman: 100_000,
      serviceNameSnapshot: 'خدمت',
      serviceDurationSnapshot: 60,
      employeeNameSnapshot: null,
      notes: null,
      cancelledBy: null,
      cancellationReason: null,
      holdExpiresAt: null,
    })
    const denied = await new BookingService().cancel(customer.user.id, blocked.id)
    assert.isFalse(denied.success)
    if (!denied.success) {
      assert.equal(denied.error.code, 'POLICY_VIOLATION')
    }

    const tightService = await Service.query().where('business_id', tight.id).firstOrFail()
    const allowed = await Booking.create({
      id: newId(),
      customerId: customer.user.id,
      businessId: tight.id,
      serviceId: tightService.id,
      employeeId: null,
      resourceKey: 'business',
      startAt: startSoon,
      endAt: startSoon.plus({ minutes: 60 }),
      status: 'confirmed',
      paymentStatus: 'paid',
      priceToman: 100_000,
      serviceNameSnapshot: 'خدمت',
      serviceDurationSnapshot: 60,
      employeeNameSnapshot: null,
      notes: null,
      cancelledBy: null,
      cancellationReason: null,
      holdExpiresAt: null,
    })
    const ok = await new BookingService().cancel(customer.user.id, allowed.id)
    assert.isTrue(ok.success)
    await allowed.refresh()
    assert.equal(allowed.paymentStatus, 'needs_refund')
  })

  test('needs_refund refund only marks refunded after gateway ok', async ({ assert }) => {
    const owner = await login('09120001010')
    const customer = await login('09120001011')
    const adminSession = await login('09120001012')
    const admin = await User.findOrFail(adminSession.user.id)
    admin.isSystemAdmin = true
    await admin.save()

    const { business, service } = await seedBusiness(owner.user.id)
    const slot = nextOpenSlot()
    const created = await new BookingService().create(customer.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slot.start,
      end: slot.end,
    })
    assert.isTrue(created.success)

    const paymentSvc = new PaymentService()
    const payment = await paymentSvc.initiate(
      customer.user.id,
      created.bookingId!,
      `idem-${newId()}`,
      { returnClient: 'web' }
    )
    const gateway = getPaymentGateway() as FakeZarinpalGateway
    await gateway.verifyPayment({ authority: payment.authority!, amountRial: payment.amount * 10 })

    // Expire hold then verify → needs_refund
    const booking = await Booking.findOrFail(created.bookingId!)
    booking.holdExpiresAt = DateTime.now().minus({ minutes: 1 })
    await booking.save()

    const settled = await paymentSvc.verify(payment.id, customer.user.id)
    assert.equal(settled.status, 'needs_refund')

    gateway.failNextRefund = true
    await assert.rejects(() => new AdminService().attemptRefund(admin.id, payment.id, 'try'))

    const still = await new AdminService().getPaymentOps(payment.id)
    assert.equal(still.status, 'needs_refund')

    const refunded = await new AdminService().attemptRefund(admin.id, payment.id, 'ok')
    assert.equal(refunded.status, 'refunded')
  })
})
