/**
 * «فقط یک موجودیت User وجود دارد.»
 * همهٔ کاربران یک حساب واحد دارند؛ قابلیت‌ها (capabilities) تعیین می‌کنند
 * کدام تجربه‌ها (مشتری / کسب‌وکار / کارمند / مدیر سیستم) برایشان فعال است.
 */

/** حالت‌های تجربهٔ کاربری موبایل — معادل سوییچ بین «نقش‌ها». */
export type UserMode = 'customer' | 'business' | 'employee'

export type AdminRole = 'super_admin' | 'ops_support' | 'finance_ops' | 'moderator'

export type UserCapability =
  | { kind: 'customer' }
  | { kind: 'owner'; businessId: EntityId }
  | { kind: 'employee'; businessId: EntityId; employeeId: EntityId }
  | { kind: 'admin'; role: AdminRole }

export interface AppUser {
  id: EntityId
  phone: string
  email?: string | null
  firstName: string
  lastName: string
  avatarUrl?: string | null
  status?: 'active' | 'inactive' | 'suspended'
  marketingOptIn?: boolean
  capabilities: UserCapability[]
  /** دسترسی ادمین سیستم (جدا از مالکیت کسب‌وکار) */
  isSystemAdmin?: boolean
  createdAt: ISODateTime
}

export interface AuthSession {
  user: AppUser
  accessToken: string
  issuedAt: ISODateTime
  expiresAt: ISODateTime
}
