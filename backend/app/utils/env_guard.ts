export interface ProductionEnvValues {
  NODE_ENV: string
  SMS_DRIVER?: string
  KAVENEGAR_API_KEY?: string
  FAKE_OTP_CODE?: string
  ZARINPAL_DRIVER?: string
  ZARINPAL_MERCHANT_ID?: string
  ZARINPAL_SANDBOX?: boolean
  ZARINPAL_CALLBACK_URL?: string
  MINIO_DRIVER?: string
  MINIO_ENDPOINT?: string
  MINIO_ACCESS_KEY?: string
  MINIO_SECRET_KEY?: string
  MINIO_BUCKET?: string
  CORS_ORIGINS?: string
  FRONTEND_URL?: string
}

/**
 * Fail-closed boot guard for `NODE_ENV=production`.
 * Prevents silent fallback to fake OTP/payment/storage providers or wildcard CORS.
 */
export function assertProductionEnvironment(values: ProductionEnvValues): void {
  if (values.NODE_ENV !== 'production') return

  const errors: string[] = []

  if (values.SMS_DRIVER !== 'kavenegar') {
    errors.push('SMS_DRIVER must be "kavenegar" in production.')
  }
  if (!values.KAVENEGAR_API_KEY?.trim()) {
    errors.push('KAVENEGAR_API_KEY is required in production.')
  }
  if (values.FAKE_OTP_CODE?.trim()) {
    errors.push('FAKE_OTP_CODE must not be set in production.')
  }

  if (values.ZARINPAL_DRIVER !== 'zarinpal') {
    errors.push('ZARINPAL_DRIVER must be "zarinpal" in production.')
  }
  if (!values.ZARINPAL_MERCHANT_ID?.trim()) {
    errors.push('ZARINPAL_MERCHANT_ID is required in production.')
  }
  if (values.ZARINPAL_SANDBOX !== false) {
    errors.push('ZARINPAL_SANDBOX must be explicitly false in production.')
  }
  if (!values.ZARINPAL_CALLBACK_URL?.trim()?.startsWith('https://')) {
    errors.push('ZARINPAL_CALLBACK_URL must use https:// in production.')
  }

  if (values.MINIO_DRIVER !== 'minio') {
    errors.push('MINIO_DRIVER must be "minio" in production.')
  }
  if (
    !values.MINIO_ENDPOINT?.trim() ||
    !values.MINIO_ACCESS_KEY?.trim() ||
    !values.MINIO_SECRET_KEY?.trim() ||
    !values.MINIO_BUCKET?.trim()
  ) {
    errors.push(
      'MINIO_ENDPOINT, MINIO_ACCESS_KEY, MINIO_SECRET_KEY, and MINIO_BUCKET are required in production.'
    )
  }

  const cors = values.CORS_ORIGINS?.trim()
  if (!cors || cors === '*') {
    errors.push('CORS_ORIGINS must be an explicit allowlist (not empty or "*") in production.')
  }

  if (!values.FRONTEND_URL?.trim()?.startsWith('https://')) {
    errors.push('FRONTEND_URL must use https:// in production.')
  }

  if (errors.length > 0) {
    throw new Error(`Invalid production environment configuration:\n- ${errors.join('\n- ')}`)
  }
}
