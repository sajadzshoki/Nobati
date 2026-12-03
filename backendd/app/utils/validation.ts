import { normalizeIranianMobile } from '#utils/phone'

export const PROFILE_NAME_MIN = 2
export const PROFILE_NAME_MAX = 24
export const SERVICE_NAME_MIN = 3
export const SERVICE_NAME_MAX = 60
export const SERVICE_DESC_MAX = 200
export const SERVICE_DURATION_MIN = 5
export const SERVICE_DURATION_MAX = 480
export const SERVICE_PRICE_MIN = 1_000
export const SERVICE_PRICE_MAX = 50_000_000
export const NOTES_MAX = 300
export const EMPLOYEE_TITLE_MAX = 40

const NAME_ALLOWED_RE = /^[\p{L}\p{M}\s\u200c]+$/u
const CONTAINS_DIGIT_RE = /\p{N}/u

export function normalizeName(value: string): string {
  return value.replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '')
}

export function validateNamePart(value: string, label: string): string | null {
  const trimmed = value.trim()
  if (trimmed.length === 0) return `${label} را وارد کنید.`
  if (CONTAINS_DIGIT_RE.test(trimmed)) return `${label} نمی‌تواند عدد داشته باشد.`
  if (!NAME_ALLOWED_RE.test(trimmed)) {
    return `${label} فقط می‌تواند حرف باشد؛ از نماد استفاده نکنید.`
  }
  const length = [...normalizeName(trimmed)].length
  if (length < PROFILE_NAME_MIN) return `${label} باید دست‌کم ${PROFILE_NAME_MIN} حرف باشد.`
  if (length > PROFILE_NAME_MAX) return `${label} نباید بیشتر از ${PROFILE_NAME_MAX} حرف باشد.`
  return null
}

/**
 * Second line of defense for avatar URLs written to `users.avatar_url` /
 * `employees.avatar_url`. The client only ever sends a URL that came back
 * from our own upload endpoint (`POST /users/me/avatar`) or a plain http(s)
 * URL — never a `data:` URI (that would mean the browser never uploaded the
 * file, only kept it in memory, which `avatarPersisted` must not lie about).
 */
export function validateAvatarUrl(url: string | null | undefined): string | null {
  if (url === undefined || url === null) return null
  if (url.startsWith('data:')) {
    return 'آواتار باید از طریق آپلود ارسال شود؛ آدرس data: پذیرفته نمی‌شود.'
  }
  const isHttp = /^https?:\/\//i.test(url)
  const isMediaPath = url.startsWith('/media/')
  if (!isHttp && !isMediaPath) return 'آدرس آواتار معتبر نیست.'
  return null
}

const SERVICE_NAME_ALLOWED_RE = /^[\p{L}\p{M}\p{N}\s\u200c().,/+-]+$/u
const SERVICE_DURATION_STEP_MINUTES = 15

export interface ServiceInputLike {
  name: string
  description?: string | null
  durationMinutes: number
  price: number
  status: 'active' | 'inactive'
}

export interface FieldError {
  message: string
  field: string
}

/**
 * Mirrors `serviceInputError` in the frontend contract (second line of
 * defense) — but also names the offending field, so `AppException.validation`
 * can point the API-CONTRACT's `field` back at the right form control
 * instead of always blaming `name`.
 */
export function validateServiceInput(input: ServiceInputLike): FieldError | null {
  const name = normalizeName(input.name ?? '')
  if (name.length === 0) return { message: 'نام سرویس را وارد کنید.', field: 'name' }
  const nameLength = [...name].length
  if (nameLength < SERVICE_NAME_MIN) {
    return { message: `نام سرویس باید دست‌کم ${SERVICE_NAME_MIN} حرف باشد.`, field: 'name' }
  }
  if (nameLength > SERVICE_NAME_MAX) {
    return { message: `نام سرویس نباید بیشتر از ${SERVICE_NAME_MAX} حرف باشد.`, field: 'name' }
  }
  if (!SERVICE_NAME_ALLOWED_RE.test(name)) {
    return {
      message: 'نام سرویس فقط می‌تواند حروف، عدد و نشانه‌های (.,/-) باشد.',
      field: 'name',
    }
  }
  const description = normalizeName(input.description ?? '')
  if (description.length > SERVICE_DESC_MAX) {
    return {
      message: `توضیح نباید بیشتر از ${SERVICE_DESC_MAX} حرف باشد.`,
      field: 'description',
    }
  }
  if (
    !Number.isInteger(input.durationMinutes) ||
    input.durationMinutes < SERVICE_DURATION_MIN ||
    input.durationMinutes > SERVICE_DURATION_MAX
  ) {
    return {
      message: `مدت سرویس باید عددی بین ${SERVICE_DURATION_MIN} تا ${SERVICE_DURATION_MAX} دقیقه باشد.`,
      field: 'durationMinutes',
    }
  }
  if (input.durationMinutes % SERVICE_DURATION_STEP_MINUTES !== 0) {
    return {
      message: `مدت سرویس باید مضربی از ${SERVICE_DURATION_STEP_MINUTES} دقیقه باشد.`,
      field: 'durationMinutes',
    }
  }
  if (
    !Number.isInteger(input.price) ||
    input.price < SERVICE_PRICE_MIN ||
    input.price > SERVICE_PRICE_MAX
  ) {
    return {
      message: `قیمت باید عددی بین ${SERVICE_PRICE_MIN.toLocaleString('en-US')} تا ${SERVICE_PRICE_MAX.toLocaleString('en-US')} تومان باشد.`,
      field: 'price',
    }
  }
  if (input.status !== 'active' && input.status !== 'inactive') {
    return { message: 'وضعیت سرویس نامعتبر است.', field: 'status' }
  }
  return null
}

const EMPLOYEE_TITLE_ALLOWED_RE = /^[\p{L}\p{M}\p{N}\s\u200c().,/+-]+$/u

export interface EmployeeInputLike {
  firstName: string
  lastName: string
  title?: string | null
  phone?: string | null
  avatarUrl?: string | null
  status: 'active' | 'inactive'
}

/** Mirrors `employeeInputError` in the frontend contract (second line of defense). */
export function validateEmployeeInput(input: EmployeeInputLike): FieldError | null {
  const firstNameError = validateNamePart(input.firstName, 'نام')
  if (firstNameError) return { message: firstNameError, field: 'firstName' }
  const lastNameError = validateNamePart(input.lastName, 'نام خانوادگی')
  if (lastNameError) return { message: lastNameError, field: 'lastName' }
  const title = normalizeName(input.title ?? '')
  if (title.length > EMPLOYEE_TITLE_MAX) {
    return {
      message: `عنوان شغلی نباید بیشتر از ${EMPLOYEE_TITLE_MAX} حرف باشد.`,
      field: 'title',
    }
  }
  if (title.length > 0 && !EMPLOYEE_TITLE_ALLOWED_RE.test(title)) {
    return {
      message: 'عنوان شغلی فقط می‌تواند حروف، عدد و نشانه‌های (.,/-) باشد.',
      field: 'title',
    }
  }
  if (input.phone) {
    const normalized = normalizeIranianMobile(input.phone)
    if (!normalized) return { message: 'شماره موبایل معتبر وارد کنید.', field: 'phone' }
  }
  const avatarError = validateAvatarUrl(input.avatarUrl)
  if (avatarError) return { message: avatarError, field: 'avatarUrl' }
  if (input.status !== 'active' && input.status !== 'inactive') {
    return { message: 'وضعیت پرسنل نامعتبر است.', field: 'status' }
  }
  return null
}
