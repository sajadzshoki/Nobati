import env from '#start/env'

/**
 * External service settings — structure only in phase 0.
 * Adapters that call these providers are implemented in later phases.
 * Secrets stay server-side; never serialize this config to API responses.
 */
const integrationsConfig = {
  minio: {
    endpoint: env.get('MINIO_ENDPOINT'),
    port: env.get('MINIO_PORT') ?? 9000,
    useSSL: env.get('MINIO_USE_SSL') ?? false,
    accessKey: env.get('MINIO_ACCESS_KEY'),
    secretKey: env.get('MINIO_SECRET_KEY'),
    bucket: env.get('MINIO_BUCKET') ?? 'vaqtino',
  },
  kavenegar: {
    apiKey: env.get('KAVENEGAR_API_KEY'),
    sender: env.get('KAVENEGAR_SENDER'),
  },
  zarinpal: {
    merchantId: env.get('ZARINPAL_MERCHANT_ID'),
    sandbox: env.get('ZARINPAL_SANDBOX') ?? true,
    callbackUrl: env.get('ZARINPAL_CALLBACK_URL'),
  },
} as const

export default integrationsConfig
