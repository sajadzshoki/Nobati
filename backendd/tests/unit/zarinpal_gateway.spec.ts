import { test } from '@japa/runner'
import { FakeZarinpalGateway, ZarinpalGateway } from '#services/payments/zarinpal_gateway'

/**
 * Amount sent to Zarinpal must always be Rials (server-derived), never a
 * client-supplied value. These tests stub `global.fetch` so no network call
 * is made — see docs/API-IMPLEMENTATION.md for the real REST v4 contract.
 */
test.group('ZarinpalGateway', (group) => {
  const originalFetch = global.fetch

  group.each.teardown(() => {
    global.fetch = originalFetch
  })

  test('requestPayment sends amount in rials to the sandbox endpoint', async ({ assert }) => {
    let capturedUrl = ''
    let capturedBody: Record<string, unknown> = {}
    global.fetch = (async (url: string, init?: RequestInit) => {
      capturedUrl = url
      capturedBody = JSON.parse(init?.body as string)
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            data: { code: 100, authority: 'A0000000000000000000000000000000000001' },
          }),
      } as Response
    }) as typeof fetch

    const gateway = new ZarinpalGateway('merchant-123', true)
    const result = await gateway.requestPayment({
      amountRial: 1_000_000, // 100,000 toman × 10
      description: 'Waqtino booking test',
      callbackUrl: 'http://127.0.0.1:3333/payments/zarinpal/callback',
    })

    assert.include(capturedUrl, 'sandbox.zarinpal.com')
    assert.equal(capturedBody.merchant_id, 'merchant-123')
    assert.equal(capturedBody.amount, 1_000_000)
    assert.include(result.paymentUrl, 'sandbox.zarinpal.com/pg/StartPay/')
    assert.equal(result.authority, 'A0000000000000000000000000000000000001')
  })

  test('verifyPayment treats code 100 and 101 as success', async ({ assert }) => {
    global.fetch = (async () => {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ data: { code: 101, ref_id: 123456 } }),
      } as Response
    }) as typeof fetch

    const gateway = new ZarinpalGateway('merchant-123', false)
    const result = await gateway.verifyPayment({ authority: 'AUTH', amountRial: 1_000_000 })
    assert.isTrue(result.ok)
    assert.equal(result.refId, '123456')
  })

  test('verifyPayment returns not-ok for a failure code', async ({ assert }) => {
    global.fetch = (async () => {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ data: { code: 51 } }),
      } as Response
    }) as typeof fetch

    const gateway = new ZarinpalGateway('merchant-123', false)
    const result = await gateway.verifyPayment({ authority: 'AUTH', amountRial: 1_000_000 })
    assert.isFalse(result.ok)
  })

  test('FakeZarinpalGateway serves fake-checkout instead of auto-OK callback', async ({ assert }) => {
    const gateway = new FakeZarinpalGateway()
    const result = await gateway.requestPayment({
      amountRial: 500_000,
      description: 'fake checkout ui',
      callbackUrl: 'http://10.0.2.2:3333/payments/zarinpal/callback',
    })
    assert.match(result.authority, /^FAKE-/)
    assert.include(result.paymentUrl, '/payments/zarinpal/fake-checkout')
    assert.include(result.paymentUrl, `Authority=${result.authority}`)
    assert.notInclude(result.paymentUrl, 'Status=OK')
  })
})
