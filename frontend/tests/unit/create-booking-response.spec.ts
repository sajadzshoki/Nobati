import { describe, expect, it } from 'vitest'
import type { CreateBookingResponse } from '~/types/booking-flow'

describe('CreateBookingResponse.paymentRequired', () => {
  it('accepts an object without paymentRequired (mock mode, unchanged behavior)', () => {
    const mockLike: CreateBookingResponse = { success: true, bookingId: 'bok_1' }
    expect(mockLike.paymentRequired).toBeUndefined()
  })

  it('accepts an explicit paymentRequired: true (api mode, online payment)', () => {
    const apiLike: CreateBookingResponse = { success: true, bookingId: 'bok_2', paymentRequired: true }
    expect(apiLike.paymentRequired).toBe(true)
  })

  it('accepts an explicit paymentRequired: false', () => {
    const apiLike: CreateBookingResponse = { success: true, bookingId: 'bok_3', paymentRequired: false }
    expect(apiLike.paymentRequired).toBe(false)
  })
})
