/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
| Integration secrets (MinIO / Kavenegar / Zarinpal) are optional in phase 0
| so the API can boot without those providers wired yet. Keys must never be
| exposed to clients.
|
*/

import { Env } from '@adonisjs/core/env'
import { assertProductionEnvironment } from '#utils/env_guard'

const env = await Env.create(new URL('../', import.meta.url), {
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  APP_KEY: Env.schema.string(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']),
  TZ: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Database (PostgreSQL + Lucid)
  |----------------------------------------------------------
  */
  DB_HOST: Env.schema.string({ format: 'host' }),
  DB_PORT: Env.schema.number(),
  DB_USER: Env.schema.string(),
  DB_PASSWORD: Env.schema.string.optional(),
  DB_DATABASE: Env.schema.string(),

  /*
  |----------------------------------------------------------
  | MinIO (phase 5+) — optional until file upload lands
  |----------------------------------------------------------
  */
  MINIO_ENDPOINT: Env.schema.string.optional(),
  MINIO_PORT: Env.schema.number.optional(),
  MINIO_USE_SSL: Env.schema.boolean.optional(),
  MINIO_ACCESS_KEY: Env.schema.string.optional(),
  MINIO_SECRET_KEY: Env.schema.string.optional(),
  MINIO_BUCKET: Env.schema.string.optional(),
  /** Overrides the auto-derived public URL base (e.g. behind a CDN/reverse proxy). */
  MINIO_PUBLIC_URL: Env.schema.string.optional(),
  /** `fake` (default when unset) = in-memory storage; `minio` = real client. */
  MINIO_DRIVER: Env.schema.enum.optional(['minio', 'fake'] as const),

  /*
  |----------------------------------------------------------
  | Kavenegar (phase 1+) — optional until OTP lands
  |----------------------------------------------------------
  */
  KAVENEGAR_API_KEY: Env.schema.string.optional(),
  KAVENEGAR_SENDER: Env.schema.string.optional(),
  /** Optional verify/lookup template name. When unset, plain SMS send is used. */
  KAVENEGAR_TEMPLATE: Env.schema.string.optional(),
  SMS_DRIVER: Env.schema.enum.optional(['kavenegar', 'fake'] as const),
  /**
   * Deterministic OTP when `SMS_DRIVER=fake` only (E2E / local). Never set
   * when using real Kavenegar. 4–8 digits.
   */
  FAKE_OTP_CODE: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Zarinpal (phase 4+) — optional until payments land
  |----------------------------------------------------------
  */
  ZARINPAL_MERCHANT_ID: Env.schema.string.optional(),
  ZARINPAL_SANDBOX: Env.schema.boolean.optional(),
  ZARINPAL_CALLBACK_URL: Env.schema.string.optional(),
  /** `fake` (default in tests / when merchant id is unset) = in-memory gateway. */
  ZARINPAL_DRIVER: Env.schema.enum.optional(['zarinpal', 'fake'] as const),

  /**
   * Origin of the Nuxt frontend (e.g. http://localhost:3000).
   * Used for web return after Zarinpal callback: `{FRONTEND_URL}/payments/return?rid=…`
   */
  FRONTEND_URL: Env.schema.string.optional(),
  /**
   * Custom scheme / deep-link base for Capacitor (default `nobati://`).
   * Native return: `{APP_DEEP_LINK_BASE}/payments/return?rid=…`
   */
  APP_DEEP_LINK_BASE: Env.schema.string.optional(),

  CORS_ORIGINS: Env.schema.string.optional(),
  AUTH_MODE: Env.schema.enum.optional(['bearer', 'cookie', 'dual'] as const),

  /*
  |----------------------------------------------------------
  | System admin bootstrap (comma-separated Iranian mobiles)
  |----------------------------------------------------------
  | Phones listed here are treated as system admins at request time even if
  | `users.is_system_admin` is false — useful for first bootstrap. Prefer
  | setting the DB flag via seed for durable grants. Never conflate with
  | business ownership.
  */
  SYSTEM_ADMIN_PHONES: Env.schema.string.optional(),

  /*
  |----------------------------------------------------------
  | Employee account linking (legacy O3 — kept disabled)
  |----------------------------------------------------------
  | Direct phone-lookup linking is an account-takeover risk. Prefer the
  | invite flow (`POST .../employees/:id/invites` + accept). This flag only
  | re-enables the legacy `POST .../link` path for emergency/dev.
  */
  EMPLOYEE_LINK_ENABLED: Env.schema.boolean.optional(),
})

assertProductionEnvironment({
  NODE_ENV: env.get('NODE_ENV'),
  SMS_DRIVER: env.get('SMS_DRIVER'),
  KAVENEGAR_API_KEY: env.get('KAVENEGAR_API_KEY'),
  FAKE_OTP_CODE: env.get('FAKE_OTP_CODE'),
  ZARINPAL_DRIVER: env.get('ZARINPAL_DRIVER'),
  ZARINPAL_MERCHANT_ID: env.get('ZARINPAL_MERCHANT_ID'),
  ZARINPAL_SANDBOX: env.get('ZARINPAL_SANDBOX'),
  ZARINPAL_CALLBACK_URL: env.get('ZARINPAL_CALLBACK_URL'),
  MINIO_DRIVER: env.get('MINIO_DRIVER'),
  MINIO_ENDPOINT: env.get('MINIO_ENDPOINT'),
  MINIO_ACCESS_KEY: env.get('MINIO_ACCESS_KEY'),
  MINIO_SECRET_KEY: env.get('MINIO_SECRET_KEY'),
  MINIO_BUCKET: env.get('MINIO_BUCKET'),
  CORS_ORIGINS: env.get('CORS_ORIGINS'),
  FRONTEND_URL: env.get('FRONTEND_URL'),
})

export default env
