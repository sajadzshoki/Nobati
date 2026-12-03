import env from '#start/env'
import app from '@adonisjs/core/services/app'
import AppException from '#exceptions/app_exception'
import { FakeSmsProvider, KavenegarSmsProvider, type SmsProvider } from '#services/sms/sms_provider'

let sharedFake: FakeSmsProvider | null = null

export function getSmsProvider(): SmsProvider {
  const isProd = app.inProduction || env.get('NODE_ENV') === 'production'
  if (isProd) {
    if (env.get('SMS_DRIVER') === 'fake' || !env.get('KAVENEGAR_API_KEY')) {
      throw AppException.server('پیکربندی سرویس پیامک در محیط تولید معتبر نیست.')
    }
    return new KavenegarSmsProvider(
      env.get('KAVENEGAR_API_KEY')!,
      env.get('KAVENEGAR_SENDER') ?? '',
      env.get('KAVENEGAR_TEMPLATE')
    )
  }

  if (app.inTest || env.get('SMS_DRIVER') === 'fake' || !env.get('KAVENEGAR_API_KEY')) {
    sharedFake ??= new FakeSmsProvider()
    return sharedFake
  }
  return new KavenegarSmsProvider(
    env.get('KAVENEGAR_API_KEY')!,
    env.get('KAVENEGAR_SENDER') ?? '',
    env.get('KAVENEGAR_TEMPLATE')
  )
}

export function getFakeSmsProvider(): FakeSmsProvider {
  const provider = getSmsProvider()
  if (!(provider instanceof FakeSmsProvider)) {
    throw new Error('Fake SMS provider is not active')
  }
  return provider
}
