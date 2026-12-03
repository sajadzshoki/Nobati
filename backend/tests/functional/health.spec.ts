import { test } from '@japa/runner'

test.group('Health', () => {
  test('GET /health returns ok payload', async ({ client, assert }) => {
    const response = await client.get('/health')

    response.assertStatus(200)
    response.assertBodyContains({
      status: 'ok',
      service: 'nobati-back',
    })

    const body = response.body()
    assert.isString(body.timestamp)
    assert.doesNotThrow(() => new Date(body.timestamp).toISOString())
  })

  test('GET /payments/zarinpal/fake-checkout escapes Authority HTML', async ({
    client,
    assert,
  }) => {
    const payload = '<script>alert(1)</script>'
    const response = await client
      .get('/payments/zarinpal/fake-checkout')
      .qs({ Authority: payload, amount: '10000' })

    response.assertStatus(200)
    const html = response.text()
    assert.notInclude(html, '<script>')
    assert.include(html, '&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  test('GET /services/:id/history-snapshot requires authentication', async ({ client }) => {
    const response = await client.get('/services/01J00000000000000000000000/history-snapshot')
    response.assertStatus(401)
  })
})
