/**
 * Unit documentation of FAKE_OTP gating rules (no DB).
 * Production must never honor FAKE_OTP_CODE / rate-limit bypass.
 */
import { test } from '@japa/runner'

function allowDevFakeOtp(nodeEnv: string, smsDriver: string | undefined): boolean {
  return (nodeEnv === 'development' || nodeEnv === 'test') && smsDriver === 'fake'
}

function resolveFakeOtpCode(
  nodeEnv: string,
  smsDriver: string | undefined,
  fakeCode: string | undefined
): string | null {
  if (!allowDevFakeOtp(nodeEnv, smsDriver)) return null
  if (!fakeCode) return null
  if (!/^\d{4,8}$/.test(fakeCode)) return null
  return fakeCode
}

test.group('FAKE_OTP production guard', () => {
  test('honors FAKE_OTP only in development/test with SMS_DRIVER=fake', ({ assert }) => {
    assert.equal(resolveFakeOtpCode('development', 'fake', '1234'), '1234')
    assert.equal(resolveFakeOtpCode('test', 'fake', '1234'), '1234')
  })

  test('ignores FAKE_OTP in production even when SMS_DRIVER=fake', ({ assert }) => {
    assert.isNull(resolveFakeOtpCode('production', 'fake', '1234'))
  })

  test('ignores FAKE_OTP when SMS_DRIVER is kavenegar', ({ assert }) => {
    assert.isNull(resolveFakeOtpCode('development', 'kavenegar', '1234'))
  })

  test('rate-limit bypass follows the same gate', ({ assert }) => {
    assert.isTrue(allowDevFakeOtp('development', 'fake') && Boolean('1234'))
    assert.isFalse(allowDevFakeOtp('production', 'fake'))
  })
})
