import { test } from '@japa/runner'
import {
  getAuthCookieOptions,
  resolveAuthMode,
  resolveAuthorizationHeader,
} from '#utils/auth_cookie'

test.group('AUTH_MODE dual cookie/bearer helpers', () => {
  test('resolveAuthMode defaults to dual and respects explicit modes', ({ assert }) => {
    assert.equal(resolveAuthMode(undefined), 'dual')
    assert.equal(resolveAuthMode('cookie'), 'cookie')
    assert.equal(resolveAuthMode('bearer'), 'bearer')
    assert.equal(resolveAuthMode('dual'), 'dual')
  })

  test('getAuthCookieOptions sets HttpOnly and SameSite=lax by default, and SameSite=none+Secure on cross-site HTTPS', ({
    assert,
  }) => {
    const opts = getAuthCookieOptions()
    assert.isTrue(opts.httpOnly)
    assert.equal(opts.sameSite, 'lax')
    assert.equal(opts.path, '/')
    assert.isAbove(opts.maxAge, 0)

    const crossSite = getAuthCookieOptions({
      header(name: string) {
        if (name.toLowerCase() === 'origin') return 'https://3000-sandbox.e2b.app'
        if (name.toLowerCase() === 'host') return '3333-sandbox.e2b.app'
        if (name.toLowerCase() === 'x-forwarded-proto') return 'https'
        return undefined
      },
      secure: () => true,
    } as never)
    assert.isTrue(crossSite.httpOnly)
    assert.isTrue(crossSite.secure)
    assert.equal(crossSite.sameSite, 'none')
  })

  test('resolveAuthorizationHeader enforces bearer, cookie, and dual precedence', ({ assert }) => {
    assert.equal(
      resolveAuthorizationHeader('dual', 'Bearer hdr-token', 'cookie-token'),
      'Bearer hdr-token'
    )
    assert.equal(
      resolveAuthorizationHeader('dual', undefined, 'cookie-token'),
      'Bearer cookie-token'
    )
    assert.equal(
      resolveAuthorizationHeader('cookie', 'Bearer hdr-token', 'cookie-token'),
      'Bearer cookie-token'
    )
    assert.isUndefined(resolveAuthorizationHeader('cookie', 'Bearer hdr-token', undefined))
    assert.equal(
      resolveAuthorizationHeader('bearer', 'Bearer hdr-token', 'cookie-token'),
      'Bearer hdr-token'
    )
    assert.isUndefined(resolveAuthorizationHeader('bearer', undefined, 'cookie-token'))
  })
})
