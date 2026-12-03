import { test } from '@japa/runner'
import { generateNumericOtp } from '#utils/otp'
import authPolicy from '#config/auth_policy'

test.group('auth OTP policy', () => {
  test('otp length matches the Nuxt pin input (4 digits)', ({ assert }) => {
    assert.equal(authPolicy.otpLength, 4)
    const code = generateNumericOtp(authPolicy.otpLength)
    assert.equal(code.length, 4)
    assert.match(code, /^\d{4}$/)
  })
})
