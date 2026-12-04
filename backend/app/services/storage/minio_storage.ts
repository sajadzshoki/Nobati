import { Client as MinioClient } from 'minio'
import type {
  ObjectStorage,
  StoredObject,
  UploadObjectInput,
} from '#services/storage/object_storage'

export interface MinioObjectStorageOptions {
  endPoint: string
  port: number
  useSSL: boolean
  accessKey: string
  secretKey: string
  bucket: string
  /** Overrides the derived `scheme://host[:port]/bucket` base when set. */
  publicUrl?: string | null
}

/**
 * Real object storage backed by MinIO (S3-compatible). Access keys stay on
 * the server — only the bucket-relative `key` is ever persisted on domain
 * rows, and `publicUrl()` never embeds credentials.
 */
export class MinioObjectStorage implements ObjectStorage {
  private readonly client: MinioClient
  private readonly bucket: string
  private readonly publicBaseUrl: string
  private ensureBucketPromise: Promise<void> | null = null

  constructor(options: MinioObjectStorageOptions) {
    this.client = new MinioClient({
      endPoint: options.endPoint,
      port: options.port,
      useSSL: options.useSSL,
      accessKey: options.accessKey,
      secretKey: options.secretKey,
    })
    this.bucket = options.bucket
    this.publicBaseUrl = (
      options.publicUrl ||
      `${options.useSSL ? 'https' : 'http'}://${options.endPoint}${
        options.port && options.port !== (options.useSSL ? 443 : 80) ? `:${options.port}` : ''
      }/${options.bucket}`
    ).replace(/\/+$/, '')
  }

  async upload(input: UploadObjectInput): Promise<{ key: string; url: string }> {
    await this.ensureBucket()
    await this.client.putObject(this.bucket, input.key, input.buffer, input.buffer.length, {
      'Content-Type': input.contentType,
    })
    return { key: input.key, url: this.publicUrl(input.key) }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.client.removeObject(this.bucket, key)
    } catch {
      // Best-effort — matches FakeObjectStorage's "dangling object is fine" stance.
    }
  }

  publicUrl(key: string): string {
    return `${this.publicBaseUrl}/${key}`
  }

  keyFromPublicUrl(url: string): string | null {
    const prefix = `${this.publicBaseUrl}/`
    if (!url.startsWith(prefix)) return null
    return decodeURIComponent(url.slice(prefix.length))
  }

  /** Best-effort byte proxy — production should prefer `publicUrl()` directly. */
  async read(key: string): Promise<StoredObject | null> {
    try {
      const stat = await this.client.statObject(this.bucket, key)
      const stream = await this.client.getObject(this.bucket, key)
      const chunks: Buffer[] = []
      for await (const chunk of stream) {
        chunks.push(chunk as Buffer)
      }
      const contentType =
        (stat.metaData?.['content-type'] as string | undefined) ?? 'application/octet-stream'
      return { buffer: Buffer.concat(chunks), contentType }
    } catch {
      return null
    }
  }

  private async ensureBucket(): Promise<void> {
    if (!this.ensureBucketPromise) {
      this.ensureBucketPromise = this.client
        .bucketExists(this.bucket)
        .then(async (exists) => {
          if (!exists) {
            await this.client.makeBucket(this.bucket)
          }
        })
        .catch((err) => {
          this.ensureBucketPromise = null
          throw err
        })
    }
    return this.ensureBucketPromise
  }
}
