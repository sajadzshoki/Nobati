import { describe, it, expect, vi, afterEach } from 'vitest'
import { MockAuthService } from '~/services/auth/mock-auth-service'
import { MockBookingService } from '~/services/bookings/mock-booking-service'
import { MockAdminService } from '~/services/admin/mock-admin-service'
import { ApiAdminService } from '~/services/admin/api-admin-service'
import { ApiNotificationService } from '~/services/notifications/api-notification-service'
import { ApiReviewService } from '~/services/reviews/api-review-service'
import { ApiDiscountService, MockDiscountService } from '~/services/content/discount-service'
import { ApiSupportService } from '~/services/content/support-service'
import { ApiBannerService } from '~/services/content/banner-service'
import type { ApiHttpClient } from '~/services/api/http-client'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Post-login session continuity & Wave 6 M4 services', () => {
  it('MockAuthService shares synchronized cookie ref across verifyOtp and downstream services without dropping session', async () => {
    let cookieValue: unknown = null
    const sharedCookie = {
      get value() {
        return cookieValue
      },
      set value(v: unknown) {
        cookieValue = v
      }
    }

    vi.stubGlobal('tryUseNuxtApp', () => ({}))
    vi.stubGlobal('useCookie', () => sharedCookie)
    vi.stubGlobal('useMockFlags', () => ({
      forceError: { value: false },
      forceEmpty: { value: false }
    }))
    vi.stubGlobal('normalizeDigits', (v: string) => v)
    vi.stubGlobal('isValidIranianMobile', (v: string) => /^09\d{9}$/.test(v))
    vi.stubGlobal('delay', async () => {})

    const auth = new MockAuthService('1111')
    const bookingSvc = new MockBookingService()

    const otp = await auth.requestOtp('09120000001')
    const session = await auth.verifyOtp({
      phone: '09120000001',
      code: '1111',
      requestId: otp.requestId
    })
    expect(session.user.phone).toBe('09120000001')

    const restored = await auth.getCurrentSession()
    expect(restored?.user.id).toBe(session.user.id)

    const mine = await bookingSvc.listMine('upcoming')
    expect(Array.isArray(mine)).toBe(true)
  })

  it('Wave 6 API services call expected endpoints', async () => {
    const request = vi.fn().mockResolvedValue({ items: [], count: 0 })
    const http = { request } as unknown as ApiHttpClient

    const notif = new ApiNotificationService(http)
    await notif.listMine()
    expect(request).toHaveBeenCalledWith('/notifications', { query: { page: 1, perPage: 50 } })
    await notif.markAllRead()
    expect(request).toHaveBeenCalledWith('/notifications/read-all', { method: 'POST' })

    const rev = new ApiReviewService(http)
    await rev.listForBusiness('biz_1')
    expect(request).toHaveBeenCalledWith('/businesses/biz_1/reviews')

    const disc = new ApiDiscountService(http)
    await disc.validate({ code: 'NOBATI10', amountToman: 200_000 })
    expect(request).toHaveBeenCalledWith('/discounts/validate', {
      method: 'POST',
      body: { code: 'NOBATI10', amountToman: 200_000 }
    })

    const sup = new ApiSupportService(http)
    await sup.create({ subject: 'تست', message: 'پیام پشتیبانی' })
    expect(request).toHaveBeenCalledWith('/support/tickets', {
      method: 'POST',
      body: { subject: 'تست', message: 'پیام پشتیبانی' }
    })

    const ban = new ApiBannerService(http)
    await ban.listActive('home_top')
    expect(request).toHaveBeenCalledWith('/banners', { query: { placement: 'home_top' } })

    const admin = new ApiAdminService(http)
    await admin.previewSegment({ maxRegistrationSeq: 1000 }, 5)
    expect(request).toHaveBeenCalledWith('/admin/segments/preview', {
      method: 'POST',
      body: { ruleSpec: { maxRegistrationSeq: 1000 }, sampleLimit: 5 }
    })
  })

  it('MockDiscountService and MockAdminService support Wave 6 commercial & ops flows', async () => {
    vi.stubGlobal('tryUseNuxtApp', () => null)
    vi.stubGlobal('delay', async () => {})

    const discSvc = new MockDiscountService()
    const valid = await discSvc.validate({ code: 'nobati10', amountToman: 100_000 })
    expect(valid.discountAmountToman).toBe(10_000)
    expect(valid.finalAmountToman).toBe(90_000)

    const auth = new MockAuthService('1111')
    const admin = new MockAdminService(auth)

    const preview = await admin.previewSegment({ minRegistrationSeq: 1 })
    expect(preview.count).toBeGreaterThan(0)

    const cmp = await admin.createCampaign({
      name: 'کمپین اول',
      ruleSpec: { minRegistrationSeq: 1 },
      messageTitle: 'هدیه',
      messageBody: 'تخفیف ویژه'
    })
    const dry = await admin.dryRunCampaign(cmp.id)
    expect(dry.preview.count).toBeGreaterThan(0)
    const exec = await admin.executeCampaign(cmp.id)
    expect(exec.sentCount).toBe(dry.preview.count)

    const revs = await admin.listReviews({ status: 'pending' })
    expect(revs.items.length).toBeGreaterThan(0)
    const approved = await admin.moderateReview(revs.items[0]!.id, 'approved')
    expect(approved.status).toBe('approved')

    const tkt = await admin.listSupportTickets({ status: 'open' })
    expect(tkt.items.length).toBeGreaterThan(0)
    const replied = await admin.replySupportTicket(tkt.items[0]!.id, {
      status: 'resolved',
      adminReply: 'حل شد'
    })
    expect(replied.status).toBe('resolved')

    const setting = await admin.upsertSetting({ key: 'maintenance_mode', value: true })
    expect(setting.value).toBe(true)
  })
})
