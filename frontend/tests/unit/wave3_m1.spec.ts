import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ApiOwnerService } from '../../app/services/owner/api-owner-service'
import { ApiBusinessService } from '../../app/services/businesses/api-business-service'
import { ApiUserService } from '../../app/services/users/api-user-service'
import type { ApiHttpClient } from '../../app/services/api/http-client'

function readAppFile(rel: string): string {
  return readFileSync(resolve(process.cwd(), 'app', rel), 'utf8')
}

describe('Wave 3 M1 frontend contracts (U-11..U-18)', () => {
  it('U-11: payment retry UI exists on booking detail & success, and booking flow refreshes PRICE_CHANGED', () => {
    const detail = readAppFile('pages/bookings/[id]/index.vue')
    const success = readAppFile('pages/booking/success.vue')
    const flowPage = readAppFile('pages/booking/index.vue')

    expect(detail).toContain('تکمیل پرداخت')
    expect(detail).toContain('services.payments.initiate')
    expect(success).toContain('تکمیل پرداخت')
    expect(success).toContain('services.payments.initiate')
    expect(flowPage).toContain('applySuggestedPrice')
  })

  it('U-12: legal pages exist, login & settings link to them, and ApiUserService.deleteAccount calls DELETE /users/me', async () => {
    const privacy = readAppFile('pages/legal/privacy.vue')
    const terms = readAppFile('pages/legal/terms.vue')
    const login = readAppFile('pages/login/index.vue')
    const settings = readAppFile('pages/settings.vue')

    expect(privacy).toContain('حریم خصوصی')
    expect(terms).toContain('قوانین و شرایط استفاده')
    expect(login).toContain('/legal/terms')
    expect(login).toContain('/legal/privacy')
    expect(settings).toContain('/legal/terms')
    expect(settings).toContain('/legal/privacy')
    expect(settings).toContain('deleteAccount')

    const request = vi.fn().mockResolvedValue({ deleted: true })
    const clearLocalSession = vi.fn().mockResolvedValue(undefined)
    const svc = new ApiUserService(
      { request } as unknown as ApiHttpClient,
      { clearLocalSession } as never,
      {} as never
    )
    const res = await svc.deleteAccount()
    expect(res.deleted).toBe(true)
    expect(request).toHaveBeenCalledWith('/users/me', { method: 'DELETE' })
    expect(clearLocalSession).toHaveBeenCalledTimes(1)
  })

  it('U-15 & U-16: CustomerHomeHeader links to /notifications without hardcoded dot; ApiOwnerService exposes booking & business endpoints', async () => {
    const header = readAppFile('components/customer/CustomerHomeHeader.vue')
    const manage = readAppFile('pages/owner/business/[businessId]/manage.vue')

    expect(header).toContain('to="/notifications"')
    expect(header).not.toContain('bg-accent')
    expect(manage).toContain('/bookings')

    const request = vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, perPage: 25 })
    const owner = new ApiOwnerService({ request } as unknown as ApiHttpClient)

    await owner.updateBusiness('biz_1', { name: 'جدید', concurrentCapacity: 2 })
    expect(request).toHaveBeenCalledWith('/owner/businesses/biz_1', {
      method: 'PATCH',
      body: { name: 'جدید', concurrentCapacity: 2 }
    })

    await owner.listBookings('biz_1', { status: 'pending', page: 2, perPage: 20 })
    expect(request).toHaveBeenCalledWith('/owner/businesses/biz_1/bookings', {
      query: { status: 'pending', page: 2, perPage: 20 }
    })

    await owner.confirmBooking('biz_1', 'bok_1')
    expect(request).toHaveBeenCalledWith('/owner/businesses/biz_1/bookings/bok_1/confirm', { method: 'POST' })

    await owner.cancelBooking('biz_1', 'bok_1', 'تداخل')
    expect(request).toHaveBeenCalledWith('/owner/businesses/biz_1/bookings/bok_1/cancel', {
      method: 'POST',
      body: { reason: 'تداخل' }
    })

    await owner.completeBooking('biz_1', 'bok_1')
    expect(request).toHaveBeenCalledWith('/owner/businesses/biz_1/bookings/bok_1/complete', { method: 'POST' })

    await owner.markNoShowBooking('biz_1', 'bok_1')
    expect(request).toHaveBeenCalledWith('/owner/businesses/biz_1/bookings/bok_1/no-show', { method: 'POST' })
  })

  it('U-17 & U-18: ApiBusinessService forwards minRating/sort/pagination; useSearch triggers nearby on sort=nearest', async () => {
    const searchState = readAppFile('composables/useSearchState.ts')
    const search = readAppFile('composables/useSearch.ts')
    const bookingsComposable = readAppFile('composables/useCustomerBookings.ts')

    expect(searchState).toContain("sort.value !== 'relevance'")
    expect(search).toContain("sort.value === 'nearest'")
    expect(bookingsComposable).toContain('enrichBatch')

    const request = vi.fn().mockResolvedValue({ items: [], total: 0, page: 2, perPage: 20 })
    const biz = new ApiBusinessService({ request } as unknown as ApiHttpClient)
    await biz.list({ search: 'مو', minRating: 4, sort: 'rating', page: 2, perPage: 20 })
    expect(request).toHaveBeenCalledWith('/businesses', {
      query: {
        search: 'مو',
        categoryId: undefined,
        minRating: 4,
        sort: 'rating',
        page: 2,
        perPage: 20
      }
    })
  })
})
