import { test } from '@japa/runner'
import { resolveCorsOrigin } from '#config/cors'

test.group('CORS production fail-closed guard', () => {
  test('rejects unset or wildcard origins in production', ({ assert }) => {
    assert.isFalse(resolveCorsOrigin(undefined, 'production'))
    assert.isFalse(resolveCorsOrigin('', 'production'))
    assert.isFalse(resolveCorsOrigin('*', 'production'))
  })

  test('parses explicit origin allowlist in production', ({ assert }) => {
    assert.deepEqual(resolveCorsOrigin('https://nobati.ir, capacitor://localhost', 'production'), [
      'https://nobati.ir',
      'capacitor://localhost',
    ])
  })

  test('allows permissive fallback only outside production', ({ assert }) => {
    assert.isTrue(resolveCorsOrigin(undefined, 'development'))
    assert.isTrue(resolveCorsOrigin('*', 'test'))
  })
})
