import { readFile } from 'node:fs/promises'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import User from '#models/user'
import { newId } from '#utils/id'
import AppException from '#exceptions/app_exception'
import { normalizeName, validateAvatarUrl, validateNamePart } from '#utils/validation'
import { getObjectStorage } from '#services/storage/object_storage'

const ALLOWED_AVATAR_SUBTYPES = new Set(['jpeg', 'jpg', 'png', 'webp'])
const MAX_AVATAR_BYTES = 2 * 1024 * 1024

export interface UpdateProfileInput {
  firstName?: string
  lastName?: string
  avatarUrl?: string | null
}

export default class ProfileService {
  /**
   * `undefined` = leave untouched, `null` = clear, string = set (must be a
   * URL our own upload endpoint produced, or a plain http(s) URL — never a
   * `data:` URI; see `validateAvatarUrl`).
   */
  async updateProfile(user: User, input: UpdateProfileInput) {
    if (input.firstName !== undefined) {
      const error = validateNamePart(input.firstName, 'نام')
      if (error) throw AppException.validation(error, 'firstName')
      user.firstName = normalizeName(input.firstName)
    }

    if (input.lastName !== undefined) {
      const error = validateNamePart(input.lastName, 'نام خانوادگی')
      if (error) throw AppException.validation(error, 'lastName')
      user.lastName = normalizeName(input.lastName)
    }

    if (input.avatarUrl !== undefined) {
      const error = validateAvatarUrl(input.avatarUrl)
      if (error) throw AppException.validation(error, 'avatarUrl')
      if (input.avatarUrl !== user.avatarUrl) {
        await this.deletePreviousAvatar(user)
        user.avatarStorageKey = null
      }
      user.avatarUrl = input.avatarUrl
    }

    await user.save()
    return { user, avatarPersisted: true as const }
  }

  async uploadAvatar(user: User, file: MultipartFile) {
    if (!file.isValid) {
      const errorType = file.errors[0]?.type
      const message =
        errorType === 'size'
          ? 'حجم تصویر نباید بیشتر از ۲ مگابایت باشد.'
          : errorType === 'extname'
            ? 'فقط تصویر jpg، png یا webp پذیرفته می‌شود.'
            : 'تصویر آواتار نامعتبر است.'
      throw AppException.validation(message, 'avatar')
    }
    if (file.type !== 'image' || !file.subtype || !ALLOWED_AVATAR_SUBTYPES.has(file.subtype)) {
      throw AppException.validation('فقط تصویر jpg، png یا webp پذیرفته می‌شود.', 'avatar')
    }
    if ((file.size ?? 0) > MAX_AVATAR_BYTES) {
      throw AppException.validation('حجم تصویر نباید بیشتر از ۲ مگابایت باشد.', 'avatar')
    }
    if (!file.tmpPath) {
      throw AppException.validation('آپلود تصویر ناموفق بود.', 'avatar')
    }

    const buffer = await readFile(file.tmpPath)
    const ext = file.subtype === 'jpeg' ? 'jpg' : file.subtype
    const key = `avatars/${user.id}/${newId()}.${ext}`
    const storage = getObjectStorage()
    const { url } = await storage.upload({
      key,
      buffer,
      contentType: `image/${file.subtype}`,
    })

    await this.deletePreviousAvatar(user)
    user.avatarUrl = url
    user.avatarStorageKey = key
    await user.save()
    return { url, persisted: true as const }
  }

  async deleteAvatar(user: User) {
    await this.deletePreviousAvatar(user)
    user.avatarUrl = null
    user.avatarStorageKey = null
    await user.save()
    return { url: null as string | null, persisted: true as const }
  }

  private async deletePreviousAvatar(user: User) {
    const storage = getObjectStorage()
    const key =
      user.avatarStorageKey ||
      (user.avatarUrl ? storage.keyFromPublicUrl?.(user.avatarUrl) : null) ||
      this.mediaKeyFromUrl(user.avatarUrl)
    if (!key) return
    try {
      await storage.delete(key)
    } catch {
      // Best-effort cleanup.
    }
  }

  /** Fallback for legacy `/media/…` URLs when `avatar_storage_key` is null. */
  private mediaKeyFromUrl(url: string | null): string | null {
    if (!url) return null
    const marker = '/media/'
    const index = url.indexOf(marker)
    if (index === -1) return null
    return decodeURIComponent(url.slice(index + marker.length))
  }
}
