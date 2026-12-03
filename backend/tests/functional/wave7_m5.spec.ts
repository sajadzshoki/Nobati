import { test } from '@japa/runner'

test.group('Wave 7 M5 — Security headers baseline (U-40)', () => {
  test('GET /health includes strict API security headers', async ({ client, assert }) => {
    const res = await client.get('/health')
    res.assertStatus(200)
    assert.equal(res.header('x-content-type-options'), 'nosniff')
    assert.equal(res.header('referrer-policy'), 'strict-origin-when-cross-origin')
    assert.equal(res.header('x-frame-options'), 'DENY')
    assert.include(res.header('content-security-policy'), "frame-ancestors 'none'")
    assert.include(res.header('content-security-policy'), "default-src 'none'")
  })

  test('GET /payments/zarinpal/fake-checkout includes HTML CSP with frame-ancestors none', async ({
    client,
    assert,
  }) => {
    const res = await client.get('/payments/zarinpal/fake-checkout?Authority=FAKE-HDR&amount=10000')
    res.assertStatus(200)
    assert.equal(res.header('x-content-type-options'), 'nosniff')
    assert.equal(res.header('x-frame-options'), 'DENY')
    assert.include(res.header('content-security-policy'), "frame-ancestors 'none'")
  })
})
