import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import env from '#start/env'
import { getObjectStorage } from '#services/storage/object_storage'

/**
 * Serves bytes back out of object storage — mainly the in-memory fake
 * driver in dev/test. Real MinIO uploads already return a direct public URL
 * (see `ProfileService.uploadAvatar`), so clients never need this route in
 * production; it always 404s there. Outside production it also works with
 * the real MinIO driver via `ObjectStorage.read()` as a best-effort proxy.
 */
export default class MediaController {
  async show({ params, response }: HttpContext) {
    if (app.inProduction || env.get('NODE_ENV') === 'production') {
      return response.notFound({
        error: { code: 'NOT_FOUND', message: 'مسیر درخواست‌شده پیدا نشد.', field: null },
      })
    }

    const segments = (params['*'] as string[] | undefined) ?? []
    const key = segments.join('/')
    const object = await getObjectStorage().read(key)
    if (!object) {
      return response.notFound({
        error: {
          code: 'NOT_FOUND',
          message: 'فایل پیدا نشد؛ در محیط MinIO واقعی از URL عمومی برگشتی آپلود استفاده کنید.',
          field: null,
        },
      })
    }

    response.header('Content-Type', object.contentType)
    return response.send(object.buffer)
  }
}
