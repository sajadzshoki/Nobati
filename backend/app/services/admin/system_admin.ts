import env from '#start/env'
import User from '#models/user'
import { normalizeIranianMobile } from '#utils/phone'

/**
 * System admin is distinct from business ownership.
 * Granted via `users.is_system_admin` or bootstrap list `SYSTEM_ADMIN_PHONES`.
 */
export function isSystemAdminUser(user: User): boolean {
  if (user.isSystemAdmin) return true
  const raw = env.get('SYSTEM_ADMIN_PHONES')
  if (!raw?.trim()) return false
  const phone = normalizeIranianMobile(user.phone) ?? user.phone
  const allowed = raw
    .split(',')
    .map((p) => normalizeIranianMobile(p.trim()) ?? p.trim())
    .filter(Boolean)
  return allowed.includes(phone)
}
