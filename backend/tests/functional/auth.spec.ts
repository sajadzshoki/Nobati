import { test } from '@japa/runner'
import { isDatabaseAvailable } from '#tests/helpers/db'
import AuthService from '#services/auth/auth_service'
import { getFakeSmsProvider } from '#services/sms/sms_factory'
import User from '#models/user'

const skipWithoutDb = async () => !(await isDatabaseAvailable())

test.group('Auth OTP', () => {
  test('request and verify otp for new user', async ({ assert, client }) => {
    getFakeSmsProvider().clear()
    const auth = new AuthService()
    const phone = '09120000001'
    const requested = await auth.requestOtp(phone, null)
    assert.isString(requested.requestId)
    assert.isUndefined((requested as { devCode?: string }).devCode)

    const code = getFakeSmsProvider().lastCodeFor(phone)
    assert.isString(code)

    const session = await auth.verifyOtp(phone, code!, requested.requestId)
    assert.equal(session.user.phone, phone)
    assert.isString(session.accessToken)
    assert.isArray(session.user.capabilities)

    const response = await client.get('/auth/me').bearerToken(session.accessToken)
    response.assertStatus(200)

    const logout = await client.post('/auth/logout').bearerToken(session.accessToken)
    assert.isTrue([200, 204].includes(logout.response.status))

    await User.query().where('phone', phone).delete()
  }).skip(skipWithoutDb, 'PostgreSQL unavailable — test not executed')

  test('concurrent verifyOtp allows only single session consumption', async ({ assert }) => {
    getFakeSmsProvider().clear()
    const auth = new AuthService()
    const phone = '09120000002'
    const requested = await auth.requestOtp(phone, null)
    const code = getFakeSmsProvider().lastCodeFor(phone)!

    const results = await Promise.allSettled([
      auth.verifyOtp(phone, code, requested.requestId),
      auth.verifyOtp(phone, code, requested.requestId),
      auth.verifyOtp(phone, code, requested.requestId),
    ])

    const fulfilled = results.filter((r) => r.status === 'fulfilled')
    const rejected = results.filter((r) => r.status === 'rejected')
    assert.lengthOf(fulfilled, 1)
    assert.lengthOf(rejected, 2)

    await User.query().where('phone', phone).delete()
  }).skip(skipWithoutDb, 'PostgreSQL unavailable — test not executed')

  test('AUTH_MODE=dual issues HttpOnly cookie for web and Bearer for native', async ({
    assert,
    client,
  }) => {
    getFakeSmsProvider().clear()
    const auth = new AuthService()
    const phone = '09120000003'
    const reqWeb = await auth.requestOtp(phone, null)
    const codeWeb = getFakeSmsProvider().lastCodeFor(phone)!

    const webRes = await client
      .post('/auth/verify-otp')
      .header('x-client-platform', 'web')
      .json({ phone, code: codeWeb, requestId: reqWeb.requestId })

    webRes.assertStatus(200)
    assert.equal(webRes.body().accessToken, '')
    const rawSetCookie = webRes.headers()['set-cookie']
    const setCookies = Array.isArray(rawSetCookie)
      ? rawSetCookie
      : rawSetCookie
        ? [rawSetCookie]
        : []
    const authCookie = setCookies.find((c: string) => c.startsWith('nobati_access_token='))
    assert.isDefined(authCookie)
    assert.include(authCookie!.toLowerCase(), 'httponly')

    const cookiePair = authCookie!.split(';')[0]
    const meWithCookie = await client.get('/auth/me').header('cookie', cookiePair)
    meWithCookie.assertStatus(200)
    assert.equal(meWithCookie.body().user.phone, phone)

    const logoutRes = await client.post('/auth/logout').header('cookie', cookiePair)
    assert.isTrue([200, 204].includes(logoutRes.response.status))

    const reqNative = await auth.requestOtp(phone, null)
    const codeNative = getFakeSmsProvider().lastCodeFor(phone)!
    const nativeRes = await client
      .post('/auth/verify-otp')
      .header('x-client-platform', 'native')
      .json({ phone, code: codeNative, requestId: reqNative.requestId })

    nativeRes.assertStatus(200)
    assert.isAbove(String(nativeRes.body().accessToken).length, 10)

    await User.query().where('phone', phone).delete()
  }).skip(skipWithoutDb, 'PostgreSQL unavailable — test not executed')

  test('rejects invalid phone via HTTP', async ({ assert, client }) => {
    const response = await client.post('/auth/request-otp').json({ phone: '123' })
    assert.isTrue([400, 422].includes(response.response.status))
    assert.properties(response.body().error ?? {}, ['code', 'message'])
  })
})
