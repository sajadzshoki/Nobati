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

  test('rejects invalid phone via HTTP', async ({ assert, client }) => {
    const response = await client.post('/auth/request-otp').json({ phone: '123' })
    assert.isTrue([400, 422].includes(response.response.status))
    assert.properties(response.body().error ?? {}, ['code', 'message'])
  })
})
