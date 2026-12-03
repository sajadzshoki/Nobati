import { test } from '@japa/runner'

test.group('Wave 6 M4 — HTTP auth & RBAC gates (functional)', () => {
  test('protected customer and admin Wave 6 endpoints reject unauthenticated requests with 401', async ({
    client,
  }) => {
    const protectedEndpoints: Array<[string, string]> = [
      ['post', '/discounts/validate'],
      ['get', '/users/me/packages'],
      ['get', '/notifications'],
      ['get', '/notifications/unread-count'],
      ['post', '/notifications/read-all'],
      ['get', '/support/tickets'],
      ['post', '/support/tickets'],
      ['post', '/businesses/00000000-0000-0000-0000-000000000000/reviews'],
      ['get', '/admin/campaigns'],
      ['post', '/admin/segments/preview'],
      ['get', '/admin/packages'],
      ['get', '/admin/discounts'],
      ['get', '/admin/reviews'],
      ['get', '/admin/support'],
      ['get', '/admin/banners'],
      ['get', '/admin/settings'],
    ]

    for (const [method, url] of protectedEndpoints) {
      const res = await (client as unknown as Record<string, (u: string) => Promise<{ status: () => number }>>)[
        method
      ](url)
      if (res.status() !== 401) {
        throw new Error(`Expected 401 for ${method.toUpperCase()} ${url}, got ${res.status()}`)
      }
    }
  })

  test('fake-checkout renders verify-fail and needs_refund dev buttons', async ({
    client,
    assert,
  }) => {
    const res = await client.get('/payments/zarinpal/fake-checkout?Authority=FAKE-123&amount=50000')
    res.assertStatus(200)
    assert.include(res.text(), 'Status=OK')
    assert.include(res.text(), 'Status=NOK')
    assert.include(res.text(), 'Status=VERIFY_FAIL')
    assert.include(res.text(), 'Status=NEEDS_REFUND')
  })
})
