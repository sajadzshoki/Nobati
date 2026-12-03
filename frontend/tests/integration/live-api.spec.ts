/**
 * Integration tests against a live AdonisJS + PostgreSQL stack.
 *
 * Prerequisites (skipped otherwise):
 *   - Backend listening on NUXT_PUBLIC_API_BASE_URL / http://127.0.0.1:3333
 *   - SMS_DRIVER=fake and FAKE_OTP_CODE set (default expectation: 1234)
 *   - Seed data present (`node ace db:seed`)
 *
 * These tests use real HTTP — they do NOT mock Api* adapters.
 * When the backend is unreachable, the suite is skipped and must be
 * reported as «اجرانشده», not as a passing connectivity proof.
 */
import { describe, expect, it } from 'vitest'

const BASE = process.env.NUXT_PUBLIC_API_BASE_URL || process.env.API_BASE_URL || 'http://127.0.0.1:3333'
const OTP = process.env.FAKE_OTP_CODE || '1234'
const CUSTOMER_PHONE = '09123333333'
const OWNER_PHONE = '09121111111'

async function api<T>(
  path: string,
  options: {
    method?: string
    body?: unknown
    token?: string
    headers?: Record<string, string>
  } = {}
): Promise<{ status: number, data: T }> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers
  }
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  const response = await fetch(`${BASE}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  })
  const text = await response.text()
  let data: T = undefined as T
  if (text) {
    try {
      data = JSON.parse(text) as T
    }
    catch {
      data = text as unknown as T
    }
  }
  return { status: response.status, data }
}

async function backendUp(): Promise<boolean> {
  try {
    const { status } = await api<{ status: string }>('/health')
    return status === 200
  }
  catch {
    return false
  }
}

async function login(phone: string): Promise<string> {
  const requested = await api<{ requestId: string }>('/auth/request-otp', {
    method: 'POST',
    body: { phone }
  })
  expect(requested.status).toBe(200)
  expect(requested.data.requestId).toBeTruthy()
  // Clear any prior challenge rate by using FAKE_OTP — if rate-limited, delete via re-try with unique? 
  const verified = await api<{ accessToken: string, user: { phone: string } }>('/auth/verify-otp', {
    method: 'POST',
    body: { phone, code: OTP, requestId: requested.data.requestId }
  })
  if (verified.status !== 200) {
    throw new Error(`verify-otp failed ${verified.status}: ${JSON.stringify(verified.data)}`)
  }
  expect(verified.data.accessToken).toBeTruthy()
  expect(verified.data.user.phone).toBe(phone)
  return verified.data.accessToken
}

const ready = await backendUp()

describe.skipIf(!ready)('HTTP integration (live Adonis + Postgres)', () => {
  it('OTP login, session, logout', async () => {
    const token = await login(CUSTOMER_PHONE)
    const me = await api<{ user: { phone: string } }>('/auth/me', { token })
    expect(me.status).toBe(200)
    expect(me.data.user.phone).toBe(CUSTOMER_PHONE)

    const logout = await api<unknown>('/auth/logout', { method: 'POST', token })
    expect([200, 204]).toContain(logout.status)

    const meAfter = await api<unknown>('/auth/me', { token })
    expect(meAfter.status).toBe(401)
  })

  it('discovery: categories, featured, popular, nearby with/without coords', async () => {
    const cats = await api<Array<{ id: string, slug: string }>>('/categories')
    expect(cats.status).toBe(200)
    expect(cats.data.length).toBeGreaterThan(0)
    expect(cats.data.some(c => c.slug === 'barber')).toBe(true)

    const featured = await api<Array<{ id: string, slug: string, status: string }>>('/businesses/featured')
    expect(featured.status).toBe(200)
    expect(featured.data.every(b => b.status === 'active')).toBe(true)
    expect(featured.data.some(b => b.slug === 'demo-barber')).toBe(true)

    const popular = await api<Array<{ id: string }>>('/businesses/popular')
    expect(popular.status).toBe(200)
    expect(popular.data.length).toBeGreaterThan(0)

    const emptyNearby = await api<unknown[]>('/businesses/nearby')
    expect(emptyNearby.status).toBe(200)
    expect(emptyNearby.data).toEqual([])

    const near = await api<Array<{ id: string, distanceKm: number }>>(
      '/businesses/nearby?lat=35.7575&lng=51.4095'
    )
    expect(near.status).toBe(200)
    expect(near.data.length).toBeGreaterThan(0)
    expect(typeof near.data[0].distanceKm).toBe('number')
  })

  it('business detail, services, employees, availability', async () => {
    const list = await api<{ items: Array<{ id: string, slug: string }> }>('/businesses')
    expect(list.status).toBe(200)
    const biz = list.data.items.find(b => b.slug === 'demo-barber')
    expect(biz).toBeTruthy()

    const detail = await api<{ id: string, name: string }>(`/businesses/${biz!.id}`)
    expect(detail.status).toBe(200)
    expect(detail.data.name).toContain('نمونه')

    const services = await api<Array<{ id: string, price: number, durationMinutes: number }>>(
      `/businesses/${biz!.id}/services`
    )
    expect(services.status).toBe(200)
    expect(services.data.length).toBeGreaterThan(0)
    expect(services.data[0].price).toBeGreaterThan(0)

    const employees = await api<Array<{ id: string, displayName: string }>>(
      `/businesses/${biz!.id}/employees`
    )
    expect(employees.status).toBe(200)
    expect(employees.data.length).toBeGreaterThan(0)

    // Next open weekday after today in Asia/Tehran ≈ pick a date string from range
    const from = new Date()
    from.setDate(from.getDate() + 1)
    const to = new Date(from)
    to.setDate(to.getDate() + 7)
    const fmt = (d: Date) => d.toISOString().slice(0, 10)
    const range = await api<Array<{ date: string, status: string }>>(
      `/businesses/${biz!.id}/availability/range?from=${fmt(from)}&to=${fmt(to)}&serviceId=${services.data[0].id}`
    )
    expect(range.status).toBe(200)
    expect(range.data.length).toBeGreaterThan(0)
  })

  it('booking create → payment initiate → callback verify → paid', async () => {
    const token = await login(CUSTOMER_PHONE)
    const list = await api<{ items: Array<{ id: string, slug: string }> }>('/businesses')
    const biz = list.data.items.find(b => b.slug === 'demo-barber')!
    const services = await api<Array<{ id: string, price: number, durationMinutes: number }>>(
      `/businesses/${biz.id}/services`
    )
    const service = services.data[0]

    // Find an open slot via range + day
    const from = new Date()
    from.setDate(from.getDate() + 1)
    const to = new Date(from)
    to.setDate(to.getDate() + 14)
    const fmt = (d: Date) => d.toISOString().slice(0, 10)
    const range = await api<Array<{ date: string, status: string, hasAvailableSlots?: boolean }>>(
      `/businesses/${biz.id}/availability/range?from=${fmt(from)}&to=${fmt(to)}&serviceId=${service.id}`
    )
    const openDay = range.data.find(d => d.status === 'open' || d.hasAvailableSlots)
    expect(openDay).toBeTruthy()

    const day = await api<{ slots: Array<{ start: string, end: string }> }>(
      `/businesses/${biz.id}/availability?date=${openDay!.date}&serviceId=${service.id}`
    )
    expect(day.status).toBe(200)
    expect(day.data.slots.length).toBeGreaterThan(0)
    const slot = day.data.slots[0]

    const created = await api<{
      success: boolean
      bookingId?: string
      paymentRequired?: boolean
      error?: { code: string }
    }>('/bookings', {
      method: 'POST',
      token,
      body: {
        businessId: biz.id,
        serviceId: service.id,
        start: slot.start,
        end: slot.end,
        price: service.price
      }
    })
    expect(created.status).toBe(200)
    expect(created.data.success).toBe(true)
    expect(created.data.bookingId).toBeTruthy()

    const payment = await api<{
      id: string
      paymentUrl?: string
      authority?: string
      status: string
      amount: number
    }>('/payments/zarinpal/request', {
      method: 'POST',
      token,
      body: {
        bookingId: created.data.bookingId,
        idempotencyKey: `e2e-${Date.now()}`,
        returnClient: 'web'
      },
      headers: { 'Idempotency-Key': `e2e-${Date.now()}` }
    })
    expect(payment.status).toBe(200)
    expect(payment.data.paymentUrl).toBeTruthy()
    expect(payment.data.authority).toBeTruthy()

    // Fake gateway paymentUrl points at callback with Status=OK
    const callbackUrl = new URL(payment.data.paymentUrl!)
    const cb = await fetch(callbackUrl.toString(), { redirect: 'manual' })
    // Either redirect to FRONTEND_URL or JSON
    expect([200, 302, 303]).toContain(cb.status)

    const verified = await api<{ id: string, status: string, bookingId: string }>(
      `/payments/${payment.data.id}/verify`,
      { method: 'POST', token }
    )
    expect(verified.status).toBe(200)
    expect(['paid', 'needs_refund']).toContain(verified.data.status)

    const booking = await api<{ id: string, status: string, paymentStatus: string }>(
      `/bookings/${created.data.bookingId}`,
      { token }
    )
    expect(booking.status).toBe(200)
    if (verified.data.status === 'paid') {
      expect(booking.data.status).toBe('confirmed')
      expect(booking.data.paymentStatus).toBe('paid')
    }

    const mine = await api<Array<{ id: string }>>('/bookings/mine?scope=upcoming', { token })
    expect(mine.status).toBe(200)
    expect(mine.data.some(b => b.id === created.data.bookingId)).toBe(true)
  })

  it('profile update, favorites toggle, owner services CRUD', async () => {
    const customerToken = await login(CUSTOMER_PHONE)
    const profile = await api<{ user: { firstName: string | null }, avatarPersisted: boolean }>(
      '/auth/me',
      {
        method: 'PATCH',
        token: customerToken,
        body: { firstName: 'مشتری', lastName: 'تست' }
      }
    )
    expect(profile.status).toBe(200)
    expect(profile.data.user.firstName).toBe('مشتری')

    const list = await api<{ items: Array<{ id: string, slug: string }> }>('/businesses')
    const bizId = list.data.items.find(b => b.slug === 'demo-barber')!.id

    const toggled = await api<boolean>(`/favorites/${bizId}/toggle`, {
      method: 'POST',
      token: customerToken
    })
    expect(toggled.status).toBe(200)
    expect(typeof toggled.data).toBe('boolean')

    const favs = await api<Array<{ business: { id: string } }>>('/favorites', {
      token: customerToken
    })
    expect(favs.status).toBe(200)

    const ownerToken = await login(OWNER_PHONE)
    const owned = await api<Array<{ business: { id: string, slug: string } }>>('/owner/businesses', {
      token: ownerToken
    })
    expect(owned.status).toBe(200)
    expect(owned.data.some(b => b.business?.slug === 'demo-barber')).toBe(true)
    const ownedBiz = owned.data.find(b => b.business.slug === 'demo-barber')!.business

    const dashboard = await api<{ upcomingCount?: number, todayCount?: number, metrics?: { upcomingCount: number } }>(
      `/owner/businesses/${ownedBiz.id}/dashboard`,
      { token: ownerToken }
    )
    expect(dashboard.status).toBe(200)
    expect(dashboard.data.metrics || dashboard.data).toBeTruthy()

    const createdService = await api<{ id: string, name: string, price: number }>(
      `/owner/businesses/${ownedBiz.id}/services`,
      {
        method: 'POST',
        token: ownerToken,
        body: {
          name: `خدمت E2E ${Date.now()}`,
          price: 150000,
          durationMinutes: 30,
          status: 'active'
        }
      }
    )
    expect([200, 201]).toContain(createdService.status)
    expect(createdService.data.id).toBeTruthy()

    const patched = await api<{ id: string, status: string }>(
      `/owner/businesses/${ownedBiz.id}/services/${createdService.data.id}/status`,
      {
        method: 'PATCH',
        token: ownerToken,
        body: { status: 'inactive' }
      }
    )
    expect(patched.status).toBe(200)
    expect(patched.data.status).toBe('inactive')
  })

  it('cancel frees the slot; reschedule keeps the same booking id', async () => {
    const token = await login(CUSTOMER_PHONE)
    const list = await api<{ items: Array<{ id: string, slug: string }> }>('/businesses')
    const biz = list.data.items.find(b => b.slug === 'demo-barber')!
    const services = await api<Array<{ id: string, price: number, durationMinutes: number }>>(
      `/businesses/${biz.id}/services`
    )
    const service = services.data[0]

    const from = new Date()
    from.setDate(from.getDate() + 2)
    const to = new Date(from)
    to.setDate(to.getDate() + 14)
    const fmt = (d: Date) => d.toISOString().slice(0, 10)
    const range = await api<Array<{ date: string, status: string, hasAvailableSlots?: boolean }>>(
      `/businesses/${biz.id}/availability/range?from=${fmt(from)}&to=${fmt(to)}&serviceId=${service.id}`
    )
    const openDays = range.data.filter(d => d.status === 'open' || d.hasAvailableSlots)
    expect(openDays.length).toBeGreaterThan(1)

    const day1 = await api<{ slots: Array<{ start: string, end: string }> }>(
      `/businesses/${biz.id}/availability?date=${openDays[0].date}&serviceId=${service.id}`
    )
    const slotA = day1.data.slots[0]
    expect(slotA).toBeTruthy()

    const created = await api<{ success: boolean, bookingId?: string }>('/bookings', {
      method: 'POST',
      token,
      body: {
        businessId: biz.id,
        serviceId: service.id,
        start: slotA.start,
        end: slotA.end,
        price: service.price
      }
    })
    expect(created.data.success).toBe(true)
    const bookingId = created.data.bookingId!

    // Pay so status becomes confirmed (cancel/reschedule need live statuses)
    const idem = `cancel-e2e-${Date.now()}`
    const payment = await api<{ id: string, paymentUrl?: string }>('/payments/zarinpal/request', {
      method: 'POST',
      token,
      body: { bookingId, idempotencyKey: idem, returnClient: 'web' },
      headers: { 'Idempotency-Key': idem }
    })
    expect(payment.status).toBe(200)
    if (payment.data.paymentUrl) {
      await fetch(payment.data.paymentUrl, { redirect: 'manual' })
    }
    const verified = await api<{ status: string }>(`/payments/${payment.data.id}/verify`, {
      method: 'POST',
      token
    })
    expect(['paid', 'needs_refund']).toContain(verified.data.status)

    // Reschedule to another open day when paid
    if (verified.data.status === 'paid') {
      const day2 = await api<{ slots: Array<{ start: string, end: string }> }>(
        `/businesses/${biz.id}/availability?date=${openDays[1].date}&serviceId=${service.id}`
      )
      const slotB = day2.data.slots[0]
      expect(slotB).toBeTruthy()

      const moved = await api<{ success: boolean, booking?: { id: string, start: string } }>(
        `/bookings/${bookingId}/reschedule`,
        {
          method: 'POST',
          token,
          body: { newStart: slotB.start, newEnd: slotB.end }
        }
      )
      expect(moved.status).toBe(200)
      expect(moved.data.success).toBe(true)
      expect(moved.data.booking?.id).toBe(bookingId)
      // Same instant may serialize as Z vs offset — compare epoch ms
      expect(Date.parse(moved.data.booking!.start)).toBe(Date.parse(slotB.start))

      // Slot A should be free again
      const day1After = await api<{ slots: Array<{ start: string }> }>(
        `/businesses/${biz.id}/availability?date=${openDays[0].date}&serviceId=${service.id}`
      )
      expect(day1After.data.slots.some(s => Date.parse(s.start) === Date.parse(slotA.start))).toBe(
        true
      )

      const cancelled = await api<{ success: boolean }>(`/bookings/${bookingId}/cancel`, {
        method: 'POST',
        token,
        body: { reason: 'e2e' }
      })
      expect(cancelled.status).toBe(200)
      expect(cancelled.data.success).toBe(true)

      const after = await api<{ status: string }>(`/bookings/${bookingId}`, { token })
      expect(after.data.status).toBe('cancelled')

      // Slot B free after cancel
      const day2After = await api<{ slots: Array<{ start: string }> }>(
        `/businesses/${biz.id}/availability?date=${openDays[1].date}&serviceId=${service.id}`
      )
      expect(day2After.data.slots.some(s => Date.parse(s.start) === Date.parse(slotB.start))).toBe(
        true
      )
    }
  })

  it('avatar upload and delete against fake storage', async () => {
    const token = await login(CUSTOMER_PHONE)
    // Minimal 1x1 PNG
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64'
    )
    const form = new FormData()
    form.append('avatar', new Blob([png], { type: 'image/png' }), 'avatar.png')

    const upload = await fetch(`${BASE}/users/me/avatar`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      body: form
    })
    expect(upload.status).toBe(200)
    const uploaded = (await upload.json()) as { url: string, persisted: boolean }
    expect(uploaded.persisted).toBe(true)
    expect(uploaded.url).toContain('/media/')

    const del = await api<{ url: null, persisted: boolean }>('/users/me/avatar', {
      method: 'DELETE',
      token
    })
    expect(del.status).toBe(200)
    expect(del.data.url).toBeNull()
  })

  it('owner employee create + availability save/reset', async () => {
    const ownerToken = await login(OWNER_PHONE)
    const owned = await api<Array<{ business: { id: string, slug: string } }>>('/owner/businesses', {
      token: ownerToken
    })
    const bizId = owned.data.find(b => b.business.slug === 'demo-barber')!.business.id

    const employee = await api<{ id: string, firstName?: string, displayName?: string }>(
      `/owner/businesses/${bizId}/employees`,
      {
        method: 'POST',
        token: ownerToken,
        body: {
          firstName: 'مینا',
          lastName: 'تستی',
          title: 'آرایشگر',
          status: 'active',
          serviceIds: []
        }
      }
    )
    expect([200, 201]).toContain(employee.status)
    expect(employee.data.id).toBeTruthy()

    const schedule = await api<{
      schedule: { days: Array<{ weekday: string, enabled: boolean, intervals: unknown[] }> } | null
    }>(`/owner/businesses/${bizId}/availability`, { token: ownerToken })
    expect(schedule.status).toBe(200)
    expect(schedule.data.schedule?.days.length).toBe(7)

    const days = schedule.data.schedule!.days.map(d =>
      d.weekday === 'friday'
        ? { ...d, enabled: false, intervals: [] }
        : {
            ...d,
            enabled: true,
            intervals: [{ start: '10:00', end: '16:00' }]
          }
    )
    const saved = await api<{ schedule: { days: typeof days } | null }>(
      `/owner/businesses/${bizId}/availability`,
      {
        method: 'PUT',
        token: ownerToken,
        body: { days }
      }
    )
    expect(saved.status).toBe(200)
    expect(saved.data.schedule?.days.some(d => d.weekday === 'saturday' && d.enabled)).toBe(true)

    const empSchedule = await api<{ source: string }>(
      `/owner/businesses/${bizId}/availability/employees/${employee.data.id}`,
      {
        method: 'PUT',
        token: ownerToken,
        body: {
          source: 'custom',
          days: days.map(d => ({
            weekday: d.weekday,
            enabled: d.enabled,
            intervals: d.intervals
          }))
        }
      }
    )
    expect(empSchedule.status).toBe(200)

    const reset = await api<{ source: string }>(
      `/owner/businesses/${bizId}/availability/employees/${employee.data.id}/override`,
      { method: 'DELETE', token: ownerToken }
    )
    expect(reset.status).toBe(200)
  })
})

// When backend is down: all tests above are skipped (skipIf). Do NOT add a
// passing placeholder here — skipped live-api must be reported as «اجرانشده»,
// not as proof that connectivity works.
