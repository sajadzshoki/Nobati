import { test } from '@japa/runner'
import { haversineKm, parseLatLng } from '#utils/geo'
import { KavenegarSmsProvider } from '#services/sms/sms_provider'
import { ZarinpalGateway } from '#services/payments/zarinpal_gateway'
import { FakeObjectStorage } from '#services/storage/object_storage'
import { MinioObjectStorage } from '#services/storage/minio_storage'

test.group('geo helpers', () => {
  test('parseLatLng rejects missing or invalid coords', ({ assert }) => {
    assert.isNull(parseLatLng(undefined, undefined))
    assert.isNull(parseLatLng('x', 'y'))
    assert.isNull(parseLatLng(91, 51))
    assert.deepEqual(parseLatLng('35.7', '51.4'), { lat: 35.7, lng: 51.4 })
  })

  test('haversineKm is roughly correct for short Tehran distance', ({ assert }) => {
    const a = { lat: 35.7575, lng: 51.4095 }
    const b = { lat: 35.7675, lng: 51.4195 }
    const km = haversineKm(a, b)
    assert.isTrue(km > 1 && km < 2.5)
  })
})

test.group('KavenegarSmsProvider (mocked network)', (group) => {
  const originalFetch = global.fetch

  group.each.teardown(() => {
    global.fetch = originalFetch
  })

  test('sendOtp with template calls verify/lookup and accepts return.status 200', async ({
    assert,
  }) => {
    let calledUrl = ''
    global.fetch = (async (url: string) => {
      calledUrl = String(url)
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ return: { status: 200, message: 'OK' } }),
      } as Response
    }) as typeof fetch

    const provider = new KavenegarSmsProvider('key-test', '1000', 'vaqtino-otp')
    await provider.sendOtp('09121234567', '1234')
    assert.include(calledUrl, 'verify/lookup.json')
    assert.include(calledUrl, 'template=vaqtino-otp')
    assert.include(calledUrl, 'receptor=09121234567')
  })

  test('sendOtp maps network failure to AppException', async ({ assert }) => {
    global.fetch = (async () => {
      throw new TypeError('fetch failed')
    }) as typeof fetch

    const provider = new KavenegarSmsProvider('key-test', '1000')
    await assert.rejects(() => provider.sendOtp('09121234567', '9999'))
  })
})

test.group('ZarinpalGateway timeout/retry (mocked)', (group) => {
  const originalFetch = global.fetch

  group.each.teardown(() => {
    global.fetch = originalFetch
  })

  test('retries once on network error then succeeds', async ({ assert }) => {
    let attempts = 0
    global.fetch = (async () => {
      attempts += 1
      if (attempts === 1) throw new TypeError('fetch failed')
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            data: { code: 100, authority: 'A0000000000000000000000000000000000001' },
          }),
      } as Response
    }) as typeof fetch

    const gateway = new ZarinpalGateway('merchant-123', true)
    const result = await gateway.requestPayment({
      amountRial: 10000,
      description: 't',
      callbackUrl: 'http://127.0.0.1:3333/callback',
    })
    assert.equal(attempts, 2)
    assert.equal(result.authority, 'A0000000000000000000000000000000000001')
  })

  test('refundPayment treats success codes as ok', async ({ assert }) => {
    global.fetch = (async () => {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ data: { code: 100, ref_id: 99 } }),
      } as Response
    }) as typeof fetch

    const gateway = new ZarinpalGateway('merchant-123', true)
    const result = await gateway.refundPayment({ authority: 'A', amountRial: 1000 })
    assert.isTrue(result.ok)
    assert.equal(result.refundRef, '99')
  })
})

test.group('object storage keyFromPublicUrl', () => {
  test('fake storage reverses /media/ URLs', ({ assert }) => {
    const storage = new FakeObjectStorage()
    const url = storage.publicUrl('avatars/u1/x.png')
    assert.equal(storage.keyFromPublicUrl(url), 'avatars/u1/x.png')
  })

  test('minio storage reverses public base URLs', ({ assert }) => {
    const storage = new MinioObjectStorage({
      endPoint: '127.0.0.1',
      port: 9000,
      useSSL: false,
      accessKey: 'a',
      secretKey: 'b',
      bucket: 'vaqtino',
      publicUrl: 'http://cdn.example/vaqtino',
    })
    const url = storage.publicUrl('avatars/u1/x.png')
    assert.equal(storage.keyFromPublicUrl(url), 'avatars/u1/x.png')
    assert.isNull(storage.keyFromPublicUrl('http://other/avatars/u1/x.png'))
  })
})
