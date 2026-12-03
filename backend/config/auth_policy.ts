/**
 * OTP / auth policy — server authority (frontend mock numbers are not used).
 */
const authConfig = {
  /** Must match the Nuxt OTP pin length (`login/otp.vue`). */
  otpLength: 4,
  otpTtlSeconds: 120,
  maxAttempts: 5,
  /** Max request-otp calls per phone in the window. */
  requestLimitPerPhone: 5,
  requestWindowMinutes: 10,
  /** Max request-otp calls per IP in the window. */
  requestLimitPerIp: 20,
  accessTokenExpiresIn: '30 days',
} as const

export default authConfig
