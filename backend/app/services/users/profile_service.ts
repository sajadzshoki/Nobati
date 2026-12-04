import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { MultipartFile } from '@adonisjs/core/bodyparser'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import Booking from '#models/booking'
import Business from '#models/business'
import Employee from '#models/employee'
import BusinessMember from '#models/business_member'
import { newId } from '#utils/id'
import AppException from '#exceptions/app_exception'
import { normalizeName, validateAvatarUrl, validateNamePart } from '#utils/validation'
import { validateAndStripAvatarExif } from '#utils/image_safety'
import { getObjectStorage } from '#services/storage/object_storage'
import bookingConfig from '#config/booking'
import ActivityService from '#services/analytics/activity_service'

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
    await ActivityService.recordSafe({
      userId: user.id,
      eventType: 'user.profile_updated',
      entityType: 'user',
      entityId: user.id,
      metadata: {
        updatedFields: [
          ...(input.firstName !== undefined ? ['firstName'] : []),
          ...(input.lastName !== undefined ? ['lastName'] : []),
          ...(input.avatarUrl !== undefined ? ['avatarUrl'] : []),
        ],
      },
    })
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

    const rawBuffer = await readFile(file.tmpPath)
    const { buffer, subtype } = validateAndStripAvatarExif(rawBuffer, file.subtype)
    const ext = subtype === 'jpeg' ? 'jpg' : subtype
    const key = `avatars/${user.id}/${newId()}.${ext}`
    const storage = getObjectStorage()
    const { url } = await storage.upload({
      key,
      buffer,
      contentType: `image/${subtype}`,
    })

    await this.deletePreviousAvatar(user)
    user.avatarUrl = url
    user.avatarStorageKey = key
    await user.save()
    await ActivityService.recordSafe({
      userId: user.id,
      eventType: 'user.avatar_updated',
      entityType: 'user',
      entityId: user.id,
    })
    return { url, persisted: true as const }
  }

  async deleteAvatar(user: User) {
    await this.deletePreviousAvatar(user)
    user.avatarUrl = null
    user.avatarStorageKey = null
    await user.save()
    return { url: null as string | null, persisted: true as const }
  }

  /**
   * Anonymizes user PII, revokes all access tokens, removes favorites/memberships,
   * and deletes stored avatar — blocked when active future bookings or non-deleted
   * active/pending businesses still depend on this account.
   */
  async deleteAccount(user: User) {
    const nowIso = DateTime.now().toUTC().toISO()!
    const activeBooking = await Booking.query()
      .where('customer_id', user.id)
      .whereIn('status', [...bookingConfig.liveStatuses])
      .where('end_at', '>', nowIso)
      .first()
    if (activeBooking) {
      throw AppException.conflict(
        'ACTIVE_BOOKINGS_EXIST',
        'تا زمانی که نوبت پیش‌رو دارید، امکان حذف حساب وجود ندارد. لطفاً ابتدا نوبت‌های فعال خود را لغو کنید.'
      )
    }

    const ownedBusiness = await Business.query()
      .where('owner_user_id', user.id)
      .whereNull('deleted_at')
      .whereIn('status', ['active', 'pending_review'])
      .first()
    if (ownedBusiness) {
      throw AppException.conflict(
        'ACTIVE_BUSINESS_OWNED',
        'شما مالک کسب‌وکار فعال در نوبتی هستید؛ پیش از حذف حساب باید وضعیت کسب‌وکار را تعیین تکلیف کنید.'
      )
    }

    await this.deletePreviousAvatar(user)

    const originalPhone = user.phone
    const anonymizedPhone = `d${createHash('sha256').update(user.id).digest('hex').slice(0, 10)}`

    await db.transaction(async (trx) => {
      await trx.from('auth_access_tokens').where('tokenable_id', user.id).delete()
      await trx.from('favorites').where('user_id', user.id).delete()
      await trx.from('otp_challenges').where('phone', originalPhone).delete()

      await Employee.query({ client: trx }).where('user_id', user.id).update({ userId: null })
      await BusinessMember.query({ client: trx }).where('user_id', user.id).delete()

      await User.query({ client: trx }).where('id', user.id).update({
        phone: anonymizedPhone,
        email: null,
        firstName: 'کاربر',
        lastName: 'حذف‌شده',
        avatarUrl: null,
        avatarStorageKey: null,
        status: 'inactive',
        deletedAt: DateTime.now().toSQL(),
      })

      await ActivityService.recordSafe(
        {
          userId: user.id,
          eventType: 'user.account_deleted',
          entityType: 'user',
          entityId: user.id,
        },
        trx
      )
    })

    return { deleted: true as const }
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
