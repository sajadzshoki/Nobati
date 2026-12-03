import { test } from '@japa/runner'
import { assertProductionEnvironment, type ProductionEnvValues } from '#utils/env_guard'

function validProductionEnv(): ProductionEnvValues {
  return {
    NODE_ENV: 'production',
    SMS_DRIVER: 'kavenegar',
    KAVENEGAR_API_KEY: 'live-key',
    ZARINPAL_DRIVER: 'zarinpal',
    ZARINPAL_MERCHANT_ID: '00000000-0000-0000-0000-000000000000',
    ZARINPAL_SANDBOX: false,
    ZARINPAL_CALLBACK_URL: 'https://api.nobati.ir/payments/zarinpal/callback',
    MINIO_DRIVER: 'minio',
    MINIO_ENDPOINT: 'minio.internal',
    MINIO_ACCESS_KEY: 'minio-access',
    MINIO_SECRET_KEY: 'minio-secret',
    MINIO_BUCKET: 'nobati-prod',
    CORS_ORIGINS: 'https://nobati.ir,capacitor://localhost',
    FRONTEND_URL: 'https://nobati.ir',
  }
}

test.group('Production fail-closed environment guard', () => {
  test('accepts complete production configuration', ({ assert }) => {
    assert.doesNotThrow(() => assertProductionEnvironment(validProductionEnv()))
  })

  test('allows fake drivers in development and test', ({ assert }) => {
    assert.doesNotThrow(() =>
      assertProductionEnvironment({
        NODE_ENV: 'development',
        SMS_DRIVER: 'fake',
        ZARINPAL_DRIVER: 'fake',
        MINIO_DRIVER: 'fake',
      })
    )
    assert.doesNotThrow(() =>
      assertProductionEnvironment({
        NODE_ENV: 'test',
        SMS_DRIVER: 'fake',
      })
    )
  })

  test('rejects fake or missing providers, wildcard CORS, and sandbox in production', ({
    assert,
  }) => {
    const cases: Array<Partial<ProductionEnvValues>> = [
      { SMS_DRIVER: 'fake' },
      { KAVENEGAR_API_KEY: '' },
      { FAKE_OTP_CODE: '1234' },
      { ZARINPAL_DRIVER: 'fake' },
      { ZARINPAL_MERCHANT_ID: '' },
      { ZARINPAL_SANDBOX: true },
      { ZARINPAL_SANDBOX: undefined },
      { ZARINPAL_CALLBACK_URL: 'http://api.nobati.ir/payments/zarinpal/callback' },
      { MINIO_DRIVER: 'fake' },
      { MINIO_BUCKET: '' },
      { CORS_ORIGINS: '*' },
      { CORS_ORIGINS: '' },
      { FRONTEND_URL: 'http://nobati.ir' },
    ]

    for (const override of cases) {
      assert.throws(() =>
        assertProductionEnvironment({
          ...validProductionEnv(),
          ...override,
        })
      )
    }
  })
})
