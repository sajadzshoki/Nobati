import { describe, expect, it } from 'vitest'
import {
  extractPaymentReturnId,
  isPaymentReturnUrl,
} from '../../app/utils/capacitor'
import { resolvePaymentReturn } from '../../app/utils/payment-return'
import { ServiceError } from '../../app/utils/errors'

describe('payment return URL helpers', () => {
  it('extracts opaque rid from web and deep-link URLs', () => {
    expect(extractPaymentReturnId('/payments/return?rid=pay_1')).toBe('pay_1')
    expect(extractPaymentReturnId('vaqtino://payments/return?rid=pay_2')).toBe('pay_2')
    expect(extractPaymentReturnId('/payments/return?paymentId=legacy')).toBe('legacy')
  })

  it('does not treat gateway Status as a payment id', () => {
    expect(extractPaymentReturnId('/payments/return?Status=OK&Authority=A')).toBeNull()
  })

  it('detects payment return URLs', () => {
    expect(isPaymentReturnUrl('vaqtino://payments/return?rid=x')).toBe(true)
    expect(isPaymentReturnUrl('https://app.example/payments/return?rid=x')).toBe(true)
    expect(isPaymentReturnUrl('https://app.example/bookings')).toBe(false)
  })
})

describe('resolvePaymentReturn', () => {
  const base = {
    isUnauthorized: (e: unknown) => e instanceof ServiceError && e.code === 'UNAUTHORIZED',
    errorMessage: (e: unknown) => (e instanceof Error ? e.message : 'err'),
  }

  it('returns missing_id when rid is absent', async () => {
    const outcome = await resolvePaymentReturn({
      ...base,
      rid: null,
      getById: async () => null,
      verify: async () => {
        throw new Error('should not verify')
      },
    })
    expect(outcome.kind).toBe('missing_id')
  })

  it('uses getById for already-paid payments (idempotent repeat return)', async () => {
    let verifyCalls = 0
    const outcome = await resolvePaymentReturn({
      ...base,
      rid: 'p1',
      getById: async () => ({ id: 'p1', bookingId: 'b1', status: 'paid' }),
      verify: async () => {
        verifyCalls += 1
        return { id: 'p1', bookingId: 'b1', status: 'paid' }
      },
    })
    expect(outcome).toEqual({ kind: 'success', bookingId: 'b1' })
    expect(verifyCalls).toBe(0)
  })

  it('verifies when payment is still redirecting', async () => {
    const outcome = await resolvePaymentReturn({
      ...base,
      rid: 'p2',
      getById: async () => ({ id: 'p2', bookingId: 'b2', status: 'redirecting' }),
      verify: async () => ({ id: 'p2', bookingId: 'b2', status: 'paid' }),
    })
    expect(outcome).toEqual({ kind: 'success', bookingId: 'b2' })
  })

  it('maps needs_refund and failed', async () => {
    const refund = await resolvePaymentReturn({
      ...base,
      rid: 'p3',
      getById: async () => ({ id: 'p3', bookingId: 'b3', status: 'needs_refund' }),
      verify: async () => ({ id: 'p3', bookingId: 'b3', status: 'needs_refund' }),
    })
    expect(refund.kind).toBe('needs_refund')

    const failed = await resolvePaymentReturn({
      ...base,
      rid: 'p4',
      getById: async () => ({ id: 'p4', bookingId: 'b4', status: 'failed' }),
      verify: async () => ({ id: 'p4', bookingId: 'b4', status: 'failed' }),
    })
    expect(failed.kind).toBe('failed')
  })

  it('maps unauthorized session', async () => {
    const outcome = await resolvePaymentReturn({
      ...base,
      rid: 'p5',
      getById: async () => {
        throw ServiceError.unauthorized()
      },
      verify: async () => {
        throw new Error('no')
      },
    })
    expect(outcome.kind).toBe('unauthorized')
  })
})
