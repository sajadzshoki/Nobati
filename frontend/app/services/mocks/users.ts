import type { AdminRole, AppUser, UserCapability } from '~/types/user'

/**
 * سناریوهای کاربر توسعه — نگاشت «شمارهٔ موبایل توسعه → پروفایل قابلیت‌ها».
 * فقط در حالت mock استفاده می‌شود؛ در UI جز در محیط توسعه نمایش داده نمی‌شود.
 *
 *   09111111111 → فقط مشتری
 *   09222222222 → مشتری + صاحب یک کسب‌وکار (باشگاه انرژی)
 *   09333333333 → مشتری + کارمند (کلینیک پارس)
 *   09123456789 → هر سه قابلیت (پیش‌فرض) + صاحب دو کسب‌وکار (نارنج و آینه) + مدیر کل (super_admin)
 *   هر شمارهٔ دیگر → کاربر جدید با قابلیت مشتری (یا نقش مدیرِ افزوده‌شده در پنل)
 */

export const DEV_PHONE_CUSTOMER = '09111111111'
export const DEV_PHONE_OWNER = '09222222222'
export const DEV_PHONE_EMPLOYEE = '09333333333'
export const DEV_PHONE_ALL = '09123456789'
export const DEV_PHONE_ADMIN = DEV_PHONE_ALL

/** پیش‌فرض نمایش در صفحهٔ ورود توسعه */
export const DEFAULT_DEV_PHONE = DEV_PHONE_ALL

const MOCK_ADMIN_ROLES_KEY = 'wq:mock-admin-roles'
const memoryAdminRoles = new Map<string, AdminRole | null>()

function readStoredMockAdminRoles(): Record<string, AdminRole | null> {
  if (!import.meta.client) return {}
  try {
    const raw = window.localStorage.getItem(MOCK_ADMIN_ROLES_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, AdminRole | null>) : {}
  }
  catch {
    return {}
  }
}

export function setMockAdminRole(phone: string, role: AdminRole | null): void {
  memoryAdminRoles.set(phone, role)
  if (!import.meta.client) return
  try {
    const current = readStoredMockAdminRoles()
    current[phone] = role
    window.localStorage.setItem(MOCK_ADMIN_ROLES_KEY, JSON.stringify(current))
  }
  catch {
    // ignore storage errors
  }
}

export function getMockAdminRoleOverride(phone: string): AdminRole | null | undefined {
  if (memoryAdminRoles.has(phone)) return memoryAdminRoles.get(phone)
  const stored = readStoredMockAdminRoles()
  if (phone in stored) return stored[phone]
  return undefined
}

const BASE = { avatarUrl: null as string | null }

export const DEV_USERS: Record<string, AppUser> = {
  [DEV_PHONE_CUSTOMER]: {
    ...BASE,
    id: 'usr_dev_negar',
    phone: DEV_PHONE_CUSTOMER,
    firstName: 'نگار',
    lastName: 'رضایی',
    capabilities: [{ kind: 'customer' }],
    createdAt: '2026-01-12T10:00:00.000Z'
  },
  [DEV_PHONE_OWNER]: {
    ...BASE,
    id: 'usr_dev_bahram',
    phone: DEV_PHONE_OWNER,
    firstName: 'بهرام',
    lastName: 'صادقی',
    capabilities: [
      { kind: 'customer' },
      { kind: 'owner', businessId: 'biz_energy' }
    ],
    createdAt: '2025-12-01T09:00:00.000Z'
  },
  [DEV_PHONE_EMPLOYEE]: {
    ...BASE,
    id: 'usr_dev_elham',
    phone: DEV_PHONE_EMPLOYEE,
    firstName: 'الهه',
    lastName: 'احمدی',
    capabilities: [
      { kind: 'customer' },
      { kind: 'employee', businessId: 'biz_pars', employeeId: 'emp_elham_pars' }
    ],
    createdAt: '2025-10-18T12:00:00.000Z'
  },
  [DEV_PHONE_ALL]: {
    ...BASE,
    id: 'usr_dev_sara',
    phone: DEV_PHONE_ALL,
    firstName: 'سارا',
    lastName: 'محمدی',
    capabilities: [
      { kind: 'customer' },
      // دو کسب‌وکار: «نارنج» (فعال، پرنوبت) و «آینه» (تازه، در انتظار بررسی)
      // — سناریوی «صاحب چند کسب‌وکار» که فاز ۸ حول آن ساخته شد
      { kind: 'owner', businessId: 'biz_narenj' },
      { kind: 'owner', businessId: 'biz_ayeneh' },
      { kind: 'employee', businessId: 'biz_pars', employeeId: 'emp_sara_pars' },
      { kind: 'admin', role: 'super_admin' }
    ],
    isSystemAdmin: true,
    createdAt: '2025-11-02T08:30:00.000Z'
  }
}

function applyAdminRoleOverride(user: AppUser): AppUser {
  const override = getMockAdminRoleOverride(user.phone)
  if (override === undefined) return user
  const baseCaps = user.capabilities.filter((c): c is Exclude<UserCapability, { kind: 'admin' }> => c.kind !== 'admin')
  return {
    ...user,
    isSystemAdmin: Boolean(override),
    capabilities: override ? [...baseCaps, { kind: 'admin', role: override }] : baseCaps
  }
}

/** کاربر شمارهٔ ناشناخته = ثبت‌نامی تازه با قابلیت مشتری (یا نقش ادمینِ ذخیره‌شده). */
export function devUserForPhone(phone: string): AppUser {
  const known = DEV_USERS[phone]
  if (known) return applyAdminRoleOverride({ ...known, capabilities: [...known.capabilities] })
  return applyAdminRoleOverride({
    id: `usr_dev_${phone}`,
    phone,
    firstName: 'کاربر',
    lastName: 'نوبتی',
    avatarUrl: null,
    capabilities: [{ kind: 'customer' }],
    createdAt: new Date().toISOString()
  })
}
