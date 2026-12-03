import { test } from '@japa/runner'

test.group('Wave 8 M6 — Readiness probe, X-Request-Id & Admin Reports RBAC', () => {
  test('GET /health generates X-Request-Id and echoes incoming X-Request-Id', async ({
    client,
    assert,
  }) => {
    const generated = await client.get('/health')
    generated.assertStatus(200)
    assert.isString(generated.header('x-request-id'))
    assert.isTrue((generated.header('x-request-id') || '').length > 5)

    const echoed = await client.get('/health').header('x-request-id', 'req-trace-wave8-123')
    echoed.assertStatus(200)
    assert.equal(echoed.header('x-request-id'), 'req-trace-wave8-123')
  })

  test('GET /ready returns 200 ready or 503 not_ready with checks object', async ({
    client,
    assert,
  }) => {
    const res = await client.get('/ready')
    assert.isTrue([200, 503].includes(res.status()))
    const body = res.body()
    assert.isObject(body.checks)
    assert.include(['ready', 'not_ready'], body.status)
    assert.isString(res.header('x-request-id'))
  })

  test('GET /admin/reports/* reject unauthenticated requests with 401', async ({ client }) => {
    const summaryRes = await client.get('/admin/reports/summary')
    summaryRes.assertStatus(401)

    const exportRes = await client.get('/admin/reports/export?dataset=bookings')
    exportRes.assertStatus(401)
  })
})
