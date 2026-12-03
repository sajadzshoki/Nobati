import { test } from '@japa/runner'
import AppException from '#exceptions/app_exception'
import { validateAndStripAvatarExif } from '#utils/image_safety'
import { SlidingWindowLimiter } from '#utils/rate_limiter'
import { MinioObjectStorage } from '#services/storage/minio_storage'
import AvailabilityManagementService from '#services/owner/availability_management_service'
import AvailabilityQueryService from '#services/availability/availability_query_service'
import availabilityConfig from '#config/availability'

test.group('Wave 3 unit hardening (U-13, U-14, U-17, U-19)', () => {
  test('U-17: AppException.rateLimited attaches retryAfter and Retry-After header', ({
    assert,
  }) => {
    const err = AppException.rateLimited('زیاد است', 42)
    assert.equal(err.status, 429)
    assert.equal(err.retryAfter, 42)

    const headers: Record<string, string> = {}
    let jsonStatus = 0
    let jsonBody: unknown = null
    const fakeCtx = {
      response: {
        header(k: string, v: string) {
          headers[k] = v
          return this
        },
        status(s: number) {
          jsonStatus = s
          return this
        },
        json(b: unknown) {
          jsonBody = b
        },
      },
    }
    void err.handle(err, fakeCtx as never)
    assert.equal(headers['Retry-After'], '42')
    assert.equal(jsonStatus, 429)
    assert.deepEqual(jsonBody, {
      error: {
        code: 'RATE_LIMIT',
        message: 'زیاد است',
        field: null,
        retryAfter: 42,
      },
    })
  })

  test('U-19: validateAndStripAvatarExif rejects non-image payloads and strips JPEG EXIF', ({
    assert,
  }) => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')
    assert.throws(() => validateAndStripAvatarExif(svg, 'jpeg'))

    // Build minimal JPEG: SOI + APP1(EXIF) + SOF0 + EOI
    const app1Payload = Buffer.from('Exif\0\0GPS_SECRET_DATA')
    const app1Len = Buffer.alloc(2)
    app1Len.writeUInt16BE(app1Payload.length + 2, 0)
    const fakeJpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8]), // SOI
      Buffer.from([0xff, 0xe1]), // APP1
      app1Len,
      app1Payload,
      Buffer.from([0xff, 0xc0, 0x00, 0x05, 0x08, 0x00, 0x01]), // SOF0 stub
      Buffer.from([0xff, 0xd9]), // EOI
    ])

    const cleaned = validateAndStripAvatarExif(fakeJpeg, 'jpeg')
    assert.equal(cleaned.subtype, 'jpeg')
    assert.isFalse(cleaned.buffer.includes(Buffer.from('GPS_SECRET_DATA')))
    assert.equal(cleaned.buffer[0], 0xff)
    assert.equal(cleaned.buffer[1], 0xd8)
  })

  test('U-19: validateAndStripAvatarExif strips PNG tEXt / eXIf chunks', ({ assert }) => {
    const makeChunk = (type: string, data: Buffer) => {
      const len = Buffer.alloc(4)
      len.writeUInt32BE(data.length, 0)
      const crc = Buffer.alloc(4)
      return Buffer.concat([len, Buffer.from(type, 'ascii'), data, crc])
    }
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    const ihdr = makeChunk('IHDR', Buffer.alloc(13))
    const textChunk = makeChunk('tEXt', Buffer.from('Comment\0secret-exif'))
    const iend = makeChunk('IEND', Buffer.alloc(0))
    const rawPng = Buffer.concat([pngSig, ihdr, textChunk, iend])

    const cleaned = validateAndStripAvatarExif(rawPng, 'png')
    assert.equal(cleaned.subtype, 'png')
    assert.isFalse(cleaned.buffer.includes(Buffer.from('secret-exif')))
    assert.isTrue(cleaned.buffer.includes(Buffer.from('IHDR')))
    assert.isTrue(cleaned.buffer.includes(Buffer.from('IEND')))
  })

  test('U-19: SlidingWindowLimiter throws 429 with retryAfter when limit exceeded', ({
    assert,
  }) => {
    const limiter = new SlidingWindowLimiter()
    limiter.hit('k1', 2, 60_000, 'محدودیت')
    limiter.hit('k1', 2, 60_000, 'محدودیت')
    let caught: AppException | null = null
    try {
      limiter.hit('k1', 2, 60_000, 'محدودیت')
    } catch (e) {
      caught = e as AppException
    }
    assert.isNotNull(caught)
    assert.equal(caught!.status, 429)
    assert.isAbove(caught!.retryAfter ?? 0, 0)
  })

  test('U-19: MinioObjectStorage resets ensureBucketPromise after failure so retry works', async ({
    assert,
  }) => {
    const storage = new MinioObjectStorage({
      endPoint: '127.0.0.1',
      port: 9000,
      useSSL: false,
      accessKey: 'a',
      secretKey: 'b',
      bucket: 'nobati',
      publicUrl: 'http://localhost:9000/nobati',
    })

    let calls = 0
    const fakeClient = {
      async bucketExists() {
        calls++
        if (calls === 1) throw new Error('transient minio down')
        return true
      },
      async makeBucket() {},
      async putObject() {},
      async removeObject() {},
    }
    ;(storage as unknown as { client: typeof fakeClient }).client = fakeClient

    await assert.rejects(
      () => storage.upload({ key: 'a.jpg', buffer: Buffer.from('x'), contentType: 'image/jpeg' }),
      /transient minio down/
    )
    const uploaded = await storage.upload({
      key: 'a.jpg',
      buffer: Buffer.from('x'),
      contentType: 'image/jpeg',
    })
    assert.equal(calls, 2)
    assert.equal(uploaded.url, 'http://localhost:9000/nobati/a.jpg')
  })

  test('U-14: normalizeWeek rejects enabled day with empty intervals (422)', ({ assert }) => {
    const svc = new AvailabilityManagementService() as unknown as {
      normalizeWeek: (days: unknown[]) => unknown
    }
    const invalidDays = availabilityConfig.weekdayOrder.map((weekday) => ({
      weekday,
      enabled: weekday === 'saturday',
      intervals: [],
    }))
    assert.throws(() => svc.normalizeWeek(invalidDays), /حداقل یک بازهٔ زمانی/)
  })

  test('U-13: AvailabilityQueryService rejects invalid YYYY-MM-DD date with 422', async ({
    assert,
  }) => {
    const svc = new AvailabilityQueryService()
    await assert.rejects(
      () => svc.getDayAvailability({ businessId: 'any', date: '2026-02-30' }),
      /تاریخ نامعتبر/
    )
    await assert.rejects(
      () => svc.getDayAvailability({ businessId: 'any', date: 'bad-date' }),
      /YYYY-MM-DD/
    )
  })
})
