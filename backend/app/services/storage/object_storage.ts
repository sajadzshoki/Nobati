import app from '@adonisjs/core/services/app'
import env from '#start/env'
import AppException from '#exceptions/app_exception'
import { MinioObjectStorage } from '#services/storage/minio_storage'

export interface UploadObjectInput {
  key: string
  buffer: Buffer
  contentType: string
}

export interface StoredObject {
  buffer: Buffer
  contentType: string
}

/**
 * Storage abstraction for user-uploaded assets (avatars today).
 * Only the `key` is ever persisted on domain rows (`users.avatar_url` holds
 * the *public URL* built from it) — never a secret/internal path.
 */
export interface ObjectStorage {
  upload(input: UploadObjectInput): Promise<{ key: string; url: string }>
  delete(key: string): Promise<void>
  publicUrl(key: string): string
  /** Only meaningful for drivers that can actually serve bytes back (fake/dev). */
  read(key: string): Promise<StoredObject | null>
  /** Reverse `publicUrl` — used for orphan cleanup when no stored key exists. */
  keyFromPublicUrl?(url: string): string | null
}

/**
 * In-memory storage used until MinIO is wired (see `MINIO_DRIVER`).
 * Bytes live only for the lifetime of the process — fine for dev/test, and
 * for phase 0 of this feature where no real object storage is provisioned.
 */
export class FakeObjectStorage implements ObjectStorage {
  private store = new Map<string, StoredObject>()

  async upload(input: UploadObjectInput): Promise<{ key: string; url: string }> {
    this.store.set(input.key, { buffer: input.buffer, contentType: input.contentType })
    return { key: input.key, url: this.publicUrl(input.key) }
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key)
  }

  publicUrl(key: string): string {
    return `http://127.0.0.1:3333/media/${key}`
  }

  keyFromPublicUrl(url: string): string | null {
    const marker = '/media/'
    const index = url.indexOf(marker)
    if (index === -1) return null
    return decodeURIComponent(url.slice(index + marker.length))
  }

  async read(key: string): Promise<StoredObject | null> {
    return this.store.get(key) ?? null
  }
}

let sharedFake: FakeObjectStorage | null = null
let sharedReal: MinioObjectStorage | null = null

/**
 * Factory mirrors `sms_factory.ts` / `payment_service.ts`'s driver-select
 * pattern: fake in tests or when `MINIO_DRIVER` is unset/`fake`; otherwise
 * a real MinIO client built from `MINIO_*` env vars.
 */
export function getObjectStorage(): ObjectStorage {
  const driver = env.get('MINIO_DRIVER')
  const isProd = app.inProduction || env.get('NODE_ENV') === 'production'
  if (isProd) {
    if (!driver || driver === 'fake') {
      throw AppException.server('پیکربندی فضای ذخیره‌سازی در محیط تولید معتبر نیست.')
    }
    sharedReal ??= createMinioStorageFromEnv()
    return sharedReal
  }

  if (app.inTest || !driver || driver === 'fake') {
    sharedFake ??= new FakeObjectStorage()
    return sharedFake
  }
  sharedReal ??= createMinioStorageFromEnv()
  return sharedReal
}

function createMinioStorageFromEnv(): MinioObjectStorage {
  const endPoint = env.get('MINIO_ENDPOINT')
  const accessKey = env.get('MINIO_ACCESS_KEY')
  const secretKey = env.get('MINIO_SECRET_KEY')
  const bucket = env.get('MINIO_BUCKET')
  if (!endPoint || !accessKey || !secretKey || !bucket) {
    throw AppException.server(
      'پیکربندی MinIO کامل نیست. متغیرهای MINIO_ENDPOINT/MINIO_ACCESS_KEY/MINIO_SECRET_KEY/MINIO_BUCKET را تنظیم کنید.'
    )
  }
  return new MinioObjectStorage({
    endPoint,
    port: env.get('MINIO_PORT') ?? 9000,
    useSSL: env.get('MINIO_USE_SSL') ?? false,
    accessKey,
    secretKey,
    bucket,
    publicUrl: env.get('MINIO_PUBLIC_URL'),
  })
}

export function getFakeObjectStorage(): FakeObjectStorage {
  const storage = getObjectStorage()
  if (!(storage instanceof FakeObjectStorage)) {
    throw new Error('Fake object storage is not active')
  }
  return storage
}
