import { test } from '@japa/runner'

test.group('Health', () => {
  test('GET /health returns ok payload', async ({ client, assert }) => {
    const response = await client.get('/health')

    response.assertStatus(200)
    response.assertBodyContains({
      status: 'ok',
      service: 'vaqtino-back',
    })

    const body = response.body()
    assert.isString(body.timestamp)
    assert.doesNotThrow(() => new Date(body.timestamp).toISOString())
  })
})
