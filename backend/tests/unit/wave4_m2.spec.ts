import { test } from '@japa/runner'
import { buildPaginationMeta, MAX_PER_PAGE, parsePagination } from '#utils/pagination'
import { hasAdminPermission, resolveAdminRole } from '#services/admin/system_admin'
import SystemAdminMiddleware from '#middleware/system_admin_middleware'
import { sanitizeActivityMetadata } from '#services/analytics/activity_service'
import { redactSecrets } from '#services/admin/audit_logger'
import User from '#models/user'

test.group('Wave 4 M2 unit tests (U-23, U-24, U-25)', () => {
  test('U-23: parsePagination and buildPaginationMeta clamp edge values safely', ({ assert }) => {
    assert.deepEqual(parsePagination({ page: 0, perPage: 500 }), {
      page: 1,
      perPage: MAX_PER_PAGE,
    })
    assert.deepEqual(parsePagination({ page: -4, perPage: -1 }), {
      page: 1,
      perPage: 25,
    })
    assert.deepEqual(parsePagination({ page: 2, perPage: 0 }), {
      page: 2,
      perPage: 25,
    })
    assert.deepEqual(parsePagination({ page: '3', perPage: '15' }), {
      page: 3,
      perPage: 15,
    })
    assert.deepEqual(parsePagination({}), {
      page: 1,
      perPage: 25,
    })

    assert.deepEqual(buildPaginationMeta(0, 1, 25), {
      total: 0,
      page: 1,
      perPage: 25,
      lastPage: 1,
    })
    assert.deepEqual(buildPaginationMeta(51, 2, 25), {
      total: 51,
      page: 2,
      perPage: 25,
      lastPage: 3,
    })
  })

  test('U-23: resolveAdminRole, hasAdminPermission, and SystemAdminMiddleware enforce role matrix', async ({
    assert,
  }) => {
    const plain = new User()
    plain.phone = '09120000001'
    plain.isSystemAdmin = false
    plain.adminRole = null
    assert.isNull(resolveAdminRole(plain))
    assert.isFalse(hasAdminPermission(plain, ['finance_ops']))

    const finance = new User()
    finance.phone = '09120000002'
    finance.isSystemAdmin = true
    finance.adminRole = 'finance_ops'
    assert.equal(resolveAdminRole(finance), 'finance_ops')
    assert.isTrue(hasAdminPermission(finance, ['finance_ops']))
    assert.isFalse(hasAdminPermission(finance, ['moderator']))

    const superAdmin = new User()
    superAdmin.phone = '09120000003'
    superAdmin.isSystemAdmin = true
    superAdmin.adminRole = null
    assert.equal(resolveAdminRole(superAdmin), 'super_admin')
    assert.isTrue(hasAdminPermission(superAdmin, ['moderator']))
    assert.isTrue(hasAdminPermission(superAdmin, ['finance_ops']))

    const middleware = new SystemAdminMiddleware()
    let passed = false
    await middleware.handle(
      { auth: { user: finance } } as never,
      async () => {
        passed = true
      },
      { roles: ['finance_ops'] }
    )
    assert.isTrue(passed)

    await assert.rejects(
      () =>
        middleware.handle({ auth: { user: finance } } as never, async () => {}, {
          roles: ['moderator'],
        }),
      /نقش مدیریتی شما مجوز انجام این عملیات را ندارد/
    )
  })

  test('U-24: sanitizeActivityMetadata strips secrets and bounds nested payloads', ({ assert }) => {
    const sanitized = sanitizeActivityMetadata({
      businessId: 'biz_1',
      otp: '123456',
      code: '9999',
      token: 'secret-token',
      accessToken: 'bearer-xyz',
      password: 'pw',
      authority: 'A0001',
      merchantId: 'm-123',
      nested: {
        secret: 'hidden',
        query: 'آرایشگاه',
      },
      tags: ['مو', 'پوست'],
    })

    assert.equal(sanitized.businessId, 'biz_1')
    assert.deepEqual(sanitized.tags, ['مو', 'پوست'])
    assert.deepEqual(sanitized.nested, { query: 'آرایشگاه' })
    assert.notProperty(sanitized, 'otp')
    assert.notProperty(sanitized, 'code')
    assert.notProperty(sanitized, 'token')
    assert.notProperty(sanitized, 'accessToken')
    assert.notProperty(sanitized, 'password')
    assert.notProperty(sanitized, 'authority')
    assert.notProperty(sanitized, 'merchantId')
  })

  test('U-25: redactSecrets recursively masks sensitive keys without mutating input', ({
    assert,
  }) => {
    const input = {
      status: 'active',
      token: 'abc',
      nested: {
        password: 'p1',
        code: '1234',
        apiKey: 'key-1',
        safe: 'ok',
      },
      items: [{ accessToken: 'tok-2', note: 'visible' }],
    }
    const redacted = redactSecrets(input)

    assert.equal(input.token, 'abc')
    assert.equal(redacted.status, 'active')
    assert.equal(redacted.token, '[REDACTED]')
    assert.equal(redacted.nested.password, '[REDACTED]')
    assert.equal(redacted.nested.code, '[REDACTED]')
    assert.equal(redacted.nested.apiKey, '[REDACTED]')
    assert.equal(redacted.nested.safe, 'ok')
    assert.equal(redacted.items[0].accessToken, '[REDACTED]')
    assert.equal(redacted.items[0].note, 'visible')
  })
})
