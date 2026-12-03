import env from '#start/env'
import User, { type AdminRole } from '#models/user'
import { normalizeIranianMobile } from '#utils/phone'

export const ADMIN_ROLES: readonly AdminRole[] = [
  'super_admin',
  'ops_support',
  'finance_ops',
  'moderator',
]

/**
 * System admin is distinct from business ownership.
 * Granted via `users.admin_role`, `users.is_system_admin`, or bootstrap list `SYSTEM_ADMIN_PHONES`.
 */
export function resolveAdminRole(user: User): AdminRole | null {
  if (user.adminRole && ADMIN_ROLES.includes(user.adminRole)) {
    return user.adminRole
  }
  if (user.isSystemAdmin) {
    return 'super_admin'
  }
  const raw = env.get('SYSTEM_ADMIN_PHONES')
  if (!raw?.trim()) return null
  const phone = normalizeIranianMobile(user.phone) ?? user.phone
  const allowed = raw
    .split(',')
    .map((p) => normalizeIranianMobile(p.trim()) ?? p.trim())
    .filter(Boolean)
  return allowed.includes(phone) ? 'super_admin' : null
}

export function isSystemAdminUser(user: User): boolean {
  return resolveAdminRole(user) !== null
}

export function hasAdminPermission(user: User, requiredRoles?: AdminRole[]): boolean {
  const role = resolveAdminRole(user)
  if (!role) return false
  if (role === 'super_admin') return true
  if (!requiredRoles || requiredRoles.length === 0) return true
  return requiredRoles.includes(role)
}
