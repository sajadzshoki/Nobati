import { ServiceError } from '~/utils/errors'
import type { ApiHttpClient } from '~/services/api/http-client'
import type { AvatarPersistResult, AvatarPreset, AvatarPreview, AvatarService } from './avatar-service'

const MAX_AVATAR_BYTES = 2 * 1024 * 1024 // ۲ مگابایت — همان سقفی که `ProfileService` بک‌اند اجرا می‌کند
// بک‌اند فقط jpg/jpeg/png/webp را می‌پذیرد (`ProfileService.uploadAvatar`) — مجموعهٔ mock
// (gif/avif/svg) اینجا عمداً کوچک‌تر است تا خطای «فرم پذیرفت، سرور رد کرد» رخ ندهد.
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

interface UploadAvatarResponse {
  url: string
  persisted: true
}

/**
 * استراتژی آواتار در حالت `api`.
 *
 *   POST /users/me/avatar (multipart)  → آپلود فایل واقعی
 *   DELETE /users/me/avatar            → حذف آواتار
 *
 * بک‌اند `avatarUrl` از نوع `data:` را در `PATCH /auth/me` رد می‌کند
 * (`validateAvatarUrl` — فقط `http(s)`/`/media/` مجازند)، پس همان چیزی که
 * mock مستقیماً در پروفایل ذخیره می‌کرد، اینجا باید *اول* آپلود شود.
 * `persist()` دقیقاً همین تبدیل را انجام می‌دهد: هر `data:` URL که برسد را
 * به فایل تبدیل و آپلود می‌کند؛ `ApiUserService.updateProfile` هرگز
 * `avatarUrl` خام را در بدنهٔ `PATCH /auth/me` نمی‌فرستد.
 */
export class ApiAvatarService implements AvatarService {
  constructor(private readonly http: ApiHttpClient) {}

  /** بک‌اند فعلاً آواتار آماده ندارد — فقط آپلود از دستگاه. */
  async listPresets(): Promise<AvatarPreset[]> {
    return []
  }

  async previewFile(file: File): Promise<AvatarPreview> {
    if (import.meta.server) {
      throw new ServiceError('AVATAR.CLIENT_ONLY', 'انتخاب تصویر فقط در سمت کاربر ممکن است.')
    }

    if (!file.type.startsWith('image/') || !ACCEPTED_TYPES.includes(file.type)) {
      throw new ServiceError(
        'AVATAR.TYPE_UNSUPPORTED',
        'فقط تصویر jpg، png یا webp پذیرفته می‌شود.',
        415
      )
    }
    if (file.size > MAX_AVATAR_BYTES) {
      throw new ServiceError(
        'AVATAR.TOO_LARGE',
        'حجم تصویر نباید بیشتر از ۲ مگابایت باشد.',
        413
      )
    }

    const url = await readAsDataUrl(file)
    // پیش‌نمایش واقعاً محلی است؛ ماندگاری فقط با «ذخیره» (persist) رخ می‌دهد
    return { url, fileName: file.name, persistable: false }
  }

  async persist(_userId: string, url: string | null): Promise<AvatarPersistResult> {
    if (url === null) {
      await this.http.request<UploadAvatarResponse>('/users/me/avatar', { method: 'DELETE' })
      return { url: null, persisted: true }
    }

    if (url.startsWith('data:')) {
      const file = await dataUrlToFile(url)
      const form = new FormData()
      form.append('avatar', file)
      const response = await this.http.request<UploadAvatarResponse>('/users/me/avatar', {
        method: 'POST',
        form
      })
      return { url: response.url, persisted: true }
    }

    // آدرسی که از قبل ماندگار بوده (بدون تغییر واقعی) — چیزی برای آپلود نیست
    return { url, persisted: true }
  }

  /** بدون پیش‌نمایش جدا در حالت api — همیشه همان مقدار ذخیره‌شده در پروفایل. */
  displayUrl(_userId: string, storedUrl: string | null): string | null {
    return storedUrl ?? null
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(
      new ServiceError('AVATAR.READ_FAILED', 'خواندن تصویر ممکن نشد. دوباره تلاش کنید.')
    )
    reader.readAsDataURL(file)
  })
}

async function dataUrlToFile(dataUrl: string): Promise<File> {
  const response = await fetch(dataUrl)
  const blob = await response.blob()
  const subtype = blob.type.split('/')[1] || 'jpg'
  const ext = subtype === 'jpeg' ? 'jpg' : subtype
  return new File([blob], `avatar.${ext}`, { type: blob.type })
}
