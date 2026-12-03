import { test } from '@japa/runner'
import { calculateDiscountAmount } from '#services/campaigns/discount_service'
import { FakeZarinpalGateway } from '#services/payments/zarinpal_gateway'
import { ALLOWED_SETTING_KEYS } from '#services/content/platform_config_service'

test.group('Wave 6 M4 unit checks', () => {
  test('calculateDiscountAmount computes percent, cap, and fixed_toman deterministically', ({
    assert,
  }) => {
    assert.equal(
      calculateDiscountAmount({ type: 'percent', value: 20, maxDiscountToman: null }, 500_000),
      100_000
    )
    assert.equal(
      calculateDiscountAmount({ type: 'percent', value: 50, maxDiscountToman: 120_000 }, 500_000),
      120_000
    )
    assert.equal(
      calculateDiscountAmount({ type: 'fixed_toman', value: 150_000, maxDiscountToman: null }, 100_000),
      100_000
    )
    assert.equal(
      calculateDiscountAmount({ type: 'fixed_toman', value: 30_000, maxDiscountToman: null }, 100_000),
      30_000
    )
  })

  test('FakeZarinpalGateway supports verify, markVerifyFail, and refund', async ({ assert }) => {
    const gw = new FakeZarinpalGateway()
    const req1 = await gw.requestPayment({
      amountRial: 100_000,
      description: 'test 1',
      callbackUrl: 'http://127.0.0.1:3333/payments/zarinpal/callback',
    })
    assert.include(req1.paymentUrl, '/payments/zarinpal/fake-checkout')

    const v1 = await gw.verifyPayment({ authority: req1.authority, amountRial: 100_000 })
    assert.isTrue(v1.ok)
    assert.isString(v1.refId)

    const r1 = await gw.refundPayment({
      authority: req1.authority,
      amountRial: 100_000,
      refId: v1.refId,
    })
    assert.isTrue(r1.ok)
    assert.isString(r1.refundRef)

    const req2 = await gw.requestPayment({
      amountRial: 200_000,
      description: 'test 2',
      callbackUrl: 'http://127.0.0.1:3333/payments/zarinpal/callback',
    })
    gw.markVerifyFail(req2.authority)
    const v2 = await gw.verifyPayment({ authority: req2.authority, amountRial: 200_000 })
    assert.isFalse(v2.ok)
  })

  test('PlatformConfigService restricts settings to allowlisted keys', ({ assert }) => {
    assert.include(ALLOWED_SETTING_KEYS, 'maintenance_mode')
    assert.include(ALLOWED_SETTING_KEYS, 'cancel_min_minutes_default')
    assert.notInclude(ALLOWED_SETTING_KEYS as readonly string[], '__proto__')
  })
})
