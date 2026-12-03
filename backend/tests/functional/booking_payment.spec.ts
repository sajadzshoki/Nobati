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
import EmployeeManagementService from '#services/owner/employee_management_service'
import BusinessCategory from '#models/business_category'
import Business from '#models/business'
import Service from '#models/service'
import BusinessAvailability from '#models/business_availability'
import Booking from '#models/booking'
import PaymentEvent from '#models/payment_event'
import { newId } from '#utils/id'
import OtpChallenge from '#models/otp_challenge'

const skipWithoutDb = async () => !(await isDatabaseAvailable())

async function login(phone: string) {
  getFakeSmsProvider().clear()
  await OtpChallenge.query().where('phone', phone).delete()
  const auth = new AuthService()
  const requested = await auth.requestOtp(phone, null)
  const code = getFakeSmsProvider().lastCodeFor(phone)!
  return auth.verifyOtp(phone, code, requested.requestId)
}

async function seedBusiness(ownerId: string, opts?: { capacity?: number; price?: number }) {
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
    geoLat: null,
    geoLng: null,
    coverImageUrl: null,
    logoUrl: null,
    gallery: [],
    ratingAverage: '0',
    ratingCount: 0,
    isVerified: false,
    status: 'active',
    ownerUserId: ownerId,
    timezone: 'Asia/Tehran',
    concurrentCapacity: opts?.capacity ?? 1,
    paymentMode: 'online_zarinpal',
    cancelMinMinutesBeforeStart: 120,
    isFeatured: false,
    isPopular: false,
    deletedAt: null,
  })
  const service = await Service.create({
    id: newId(),
    businessId: business.id,
    name: 'خدمت تست',
    description: null,
    priceToman: opts?.price ?? 100_000,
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
    // Luxon: 5 = Friday
    day = day.plus({ days: 1 })
  }
  const start = day.set({ hour: 10, minute: 0, second: 0, millisecond: 0 })
  const end = start.plus({ minutes: durationMinutes })
  return { start: start.toISO()!, end: end.toISO()! }
}

test.group('Booking + payment sensitive scenarios', (group) => {
  group.tap((t) => t.skip(skipWithoutDb, 'PostgreSQL unavailable — test not executed'))

  test('two concurrent creates for last capacity — only one succeeds', async ({ assert }) => {
    const session = await login('09120001001')
    const { business, service } = await seedBusiness(session.user.id, { capacity: 1 })
    const slot = nextOpenSlot()
    const bookings = new BookingService()

    const [a, b] = await Promise.all([
      bookings.create(session.user.id, {
        businessId: business.id,
        serviceId: service.id,
        start: slot.start,
        end: slot.end,
        price: service.priceToman,
      }),
      bookings.create(session.user.id, {
        businessId: business.id,
        serviceId: service.id,
        start: slot.start,
        end: slot.end,
        price: service.priceToman,
      }),
    ])

    const successes = [a, b].filter((r) => r.success)
    const failures = [a, b].filter((r) => !r.success)
    assert.lengthOf(successes, 1)
    assert.lengthOf(failures, 1)
    assert.equal((failures[0] as { error: { code: string } }).error.code, 'SLOT_UNAVAILABLE')
  })

  test('hold expiry after 15 minutes releases the slot', async ({ assert }) => {
    const session = await login('09120001002')
    const { business, service } = await seedBusiness(session.user.id)
    const slot = nextOpenSlot()
    const bookings = new BookingService()
    const created = await bookings.create(session.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slot.start,
      end: slot.end,
      price: service.priceToman,
    })
    assert.isTrue(created.success)
    const bookingId = (created as { bookingId: string }).bookingId

    const row = await Booking.findOrFail(bookingId)
    row.holdExpiresAt = DateTime.now().minus({ minutes: 1 })
    await row.save()

    await bookings.expireHold(bookingId)
    await row.refresh()
    assert.equal(row.status, 'cancelled')
    assert.equal(row.paymentStatus, 'expired')

    const again = await bookings.create(session.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slot.start,
      end: slot.end,
      price: service.priceToman,
    })
    assert.isTrue(again.success)
  })

  test('duplicate zarinpal callback is idempotent', async ({ assert }) => {
    const session = await login('09120001003')
    const { business, service } = await seedBusiness(session.user.id)
    const slot = nextOpenSlot()
    const bookings = new BookingService()
    const created = await bookings.create(session.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slot.start,
      end: slot.end,
      price: service.priceToman,
    })
    assert.isTrue(created.success)
    const bookingId = (created as { bookingId: string }).bookingId

    const payments = new PaymentService()
    const initiated = await payments.initiate(session.user.id, bookingId, `idem-${newId()}`)
    const first = await payments.handleCallback(initiated.authority, 'OK')
    const second = await payments.handleCallback(initiated.authority, 'OK')

    assert.equal(first.status, 'paid')
    assert.equal(second.status, 'paid')
    assert.equal(first.refId, second.refId)

    const booking = await Booking.findOrFail(bookingId)
    assert.equal(booking.status, 'confirmed')
    assert.equal(booking.paymentStatus, 'paid')

    const events = await PaymentEvent.query().where('payment_id', initiated.id)
    const callbacks = events.filter((e) => e.eventType === 'callback')
    assert.lengthOf(callbacks, 1)
  })

  test('duplicate verify is idempotent', async ({ assert }) => {
    const session = await login('09120001004')
    const { business, service } = await seedBusiness(session.user.id)
    const slot = nextOpenSlot()
    const bookings = new BookingService()
    const created = await bookings.create(session.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slot.start,
      end: slot.end,
      price: service.priceToman,
    })
    const bookingId = (created as { bookingId: string }).bookingId
    const payments = new PaymentService()
    const initiated = await payments.initiate(session.user.id, bookingId, `idem-${newId()}`)

    // Simulate gateway success without callback path
    const gateway = getPaymentGateway() as FakeZarinpalGateway
    gateway.authorities.set(initiated.authority, {
      amountRial: initiated.amount * 10,
      paid: false,
      refunded: false,
    })

    const first = await payments.verify(initiated.id, session.user.id)
    const second = await payments.verify(initiated.id, session.user.id)
    assert.equal(first.status, 'paid')
    assert.equal(second.status, 'paid')
    assert.equal(first.refId, second.refId)

    const verifyEvents = await PaymentEvent.query()
      .where('payment_id', initiated.id)
      .where('event_type', 'verify')
    assert.lengthOf(verifyEvents, 1)
  })

  test('successful gateway verify after hold expiry → needs_refund, not confirmed', async ({
    assert,
  }) => {
    const session = await login('09120001005')
    const { business, service } = await seedBusiness(session.user.id)
    const slot = nextOpenSlot()
    const bookings = new BookingService()
    const created = await bookings.create(session.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slot.start,
      end: slot.end,
      price: service.priceToman,
    })
    const bookingId = (created as { bookingId: string }).bookingId
    const payments = new PaymentService()
    const initiated = await payments.initiate(session.user.id, bookingId, `idem-${newId()}`)

    const booking = await Booking.findOrFail(bookingId)
    booking.holdExpiresAt = DateTime.now().minus({ minutes: 1 })
    await booking.save()

    const gateway = getPaymentGateway() as FakeZarinpalGateway
    gateway.authorities.set(initiated.authority, {
      amountRial: initiated.amount * 10,
      paid: false,
      refunded: false,
    })

    const result = await payments.verify(initiated.id, session.user.id)
    assert.equal(result.status, 'needs_refund')
    assert.equal((result as { opsAction?: string }).opsAction, 'refund_required')

    await booking.refresh()
    assert.equal(booking.status, 'cancelled')
    assert.notEqual(booking.paymentStatus, 'paid')

    const events = await PaymentEvent.query()
      .where('payment_id', initiated.id)
      .where('event_type', 'captured_unconfirmable')
    assert.lengthOf(events, 1)

    // Duplicate verify/callback stays idempotent — no second event, same status.
    const second = await payments.verify(initiated.id, session.user.id)
    assert.equal(second.status, 'needs_refund')
    const thirdViaCallback = await payments.handleCallback(initiated.authority, 'OK')
    assert.equal(thirdViaCallback.status, 'needs_refund')

    const eventsAfter = await PaymentEvent.query()
      .where('payment_id', initiated.id)
      .where('event_type', 'captured_unconfirmable')
    assert.lengthOf(eventsAfter, 1)
  })

  test('PRICE_CHANGED when client price differs from server', async ({ assert }) => {
    const session = await login('09120001006')
    const { business, service } = await seedBusiness(session.user.id, { price: 200_000 })
    const slot = nextOpenSlot()
    const result = await new BookingService().create(session.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slot.start,
      end: slot.end,
      price: 150_000,
    })
    assert.isFalse(result.success)
    assert.equal((result as { error: { code: string } }).error.code, 'PRICE_CHANGED')
  })

  test('cancel releases slot for a new booking', async ({ assert }) => {
    const session = await login('09120001007')
    const { business, service } = await seedBusiness(session.user.id)
    const slot = nextOpenSlot()
    const bookings = new BookingService()

    // at_venue so cancel policy applies to confirmed without payment dance
    business.paymentMode = 'at_venue'
    await business.save()

    const created = await bookings.create(session.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slot.start,
      end: slot.end,
      price: service.priceToman,
    })
    assert.isTrue(created.success)
    const bookingId = (created as { bookingId: string }).bookingId

    const cancelled = await bookings.cancel(session.user.id, bookingId)
    assert.isTrue(cancelled.success)

    const again = await bookings.create(session.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slot.start,
      end: slot.end,
      price: service.priceToman,
    })
    assert.isTrue(again.success)
  })

  test('idempotencyKey is scoped per user, guards expired hold, and retry returns checkout URL', async ({
    assert,
  }) => {
    const userA = await login('09120001008')
    const userB = await login('09120001009')
    const { business, service } = await seedBusiness(userA.user.id)
    const slotA = nextOpenSlot()
    const slotB = {
      start: DateTime.fromISO(slotA.start).plus({ hours: 2 }).toISO()!,
      end: DateTime.fromISO(slotA.end).plus({ hours: 2 }).toISO()!,
    }
    const bookings = new BookingService()
    const createdA = await bookings.create(userA.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slotA.start,
      end: slotA.end,
      price: service.priceToman,
    })
    const createdB = await bookings.create(userB.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slotB.start,
      end: slotB.end,
      price: service.priceToman,
    })
    assert.isTrue(createdA.success && createdB.success)

    const payments = new PaymentService()
    const sharedKey = `shared-${newId()}`
    const pA = await payments.initiate(userA.user.id, createdA.bookingId!, sharedKey)
    const pB = await payments.initiate(userB.user.id, createdB.bookingId!, sharedKey)
    assert.notEqual(pA.id, pB.id)
    assert.equal(pB.bookingId, createdB.bookingId)

    // Retry for userA returns checkout URL (never callback?Status=OK)
    const retryA = await payments.initiate(userA.user.id, createdA.bookingId!, sharedKey)
    assert.equal(retryA.id, pA.id)
    assert.isDefined(retryA.paymentUrl)
    assert.notInclude(retryA.paymentUrl!, 'Status=OK')

    // Expired hold cannot initiate new payment
    const bookingB = await Booking.findOrFail(createdB.bookingId!)
    bookingB.holdExpiresAt = DateTime.now().minus({ minutes: 1 })
    await bookingB.save()
    const slotC = {
      start: DateTime.fromISO(slotA.start).plus({ hours: 4 }).toISO()!,
      end: DateTime.fromISO(slotA.end).plus({ hours: 4 }).toISO()!,
    }
    const createdC = await bookings.create(userB.user.id, {
      businessId: business.id,
      serviceId: service.id,
      start: slotC.start,
      end: slotC.end,
      price: service.priceToman,
    })
    const bookingC = await Booking.findOrFail(createdC.bookingId!)
    bookingC.holdExpiresAt = DateTime.now().minus({ minutes: 1 })
    await bookingC.save()
    await assert.rejects(() => payments.initiate(userB.user.id, bookingC.id, `exp-${newId()}`))
  })
})

test.group('Owner access control', (group) => {
  group.tap((t) => t.skip(skipWithoutDb, 'PostgreSQL unavailable — test not executed'))

  test('foreign owner gets 403; unknown id gets 404', async ({ assert, client }) => {
    const owner = await login('09120002001')
    const stranger = await login('09120002002')
    const { business } = await seedBusiness(owner.user.id)

    const forbidden = await client
      .get(`/owner/businesses/${business.id}`)
      .bearerToken(stranger.accessToken)
    assert.equal(forbidden.response.status, 403)
    assert.equal(forbidden.body().error?.code, 'FORBIDDEN')

    const missing = await client.get(`/owner/businesses/${newId()}`).bearerToken(owner.accessToken)
    assert.equal(missing.response.status, 404)
    assert.equal(missing.body().error?.code, 'NOT_FOUND')

    const ok = await client.get(`/owner/businesses/${business.id}`).bearerToken(owner.accessToken)
    assert.equal(ok.response.status, 200)
  })
})

test.group('Employee account linking (O3 — disabled by default)', (group) => {
  group.tap((t) => t.skip(skipWithoutDb, 'PostgreSQL unavailable — test not executed'))

  test('POST .../employees/:id/link returns 403 when EMPLOYEE_LINK_ENABLED is unset', async ({
    assert,
    client,
  }) => {
    const owner = await login('09120004001')
    const other = await login('09120004002')
    const { business } = await seedBusiness(owner.user.id)
    const employee = await new EmployeeManagementService().create(owner.user.id, business.id, {
      firstName: 'کارمند',
      lastName: 'تست',
      title: null,
      phone: '09120004009',
      avatarUrl: null,
      status: 'active',
      serviceIds: [],
    })
    assert.equal(employee.firstName, 'کارمند')
    assert.equal(employee.lastName, 'تست')
    assert.equal(employee.phone, '09120004009')
    assert.isNull(employee.userId)

    const response = await client
      .post(`/owner/businesses/${business.id}/employees/${employee.id}/link`)
      .bearerToken(owner.accessToken)
      .json({ phone: other.user.phone })

    assert.equal(response.response.status, 403)
    assert.equal(response.body().error?.code, 'FORBIDDEN')
  })
})
