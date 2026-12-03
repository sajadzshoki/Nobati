import type { EntityId } from '~/types/common'
import type { OwnerEmployeeInvite } from '~/types/employee-workspace'

export interface MockInviteRecord extends OwnerEmployeeInvite {
  token: string
  businessId: EntityId
  businessName: string
  employeeId: EntityId
  employeeName: string
}

const INVITE_COOKIE = 'wq_employee_invites'

function canUseCookie(): boolean {
  return Boolean(tryUseNuxtApp())
}

function cookie() {
  return useCookie<MockInviteRecord[] | null>(INVITE_COOKIE, {
    default: () => null,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60
  })
}

function readAll(): MockInviteRecord[] {
  if (!canUseCookie()) return []
  return cookie().value ?? []
}

function writeAll(records: MockInviteRecord[]): void {
  if (!canUseCookie()) return
  cookie().value = records
}

export function listMockInvitesForEmployee(businessId: EntityId, employeeId: EntityId): MockInviteRecord[] {
  return readAll()
    .filter(r => r.businessId === businessId && r.employeeId === employeeId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

export function listMockPendingInvitesForPhone(phone: string): MockInviteRecord[] {
  const now = Date.now()
  return readAll()
    .filter(r =>
      r.phone === phone
      && r.status === 'pending'
      && !r.acceptedAt
      && !r.revokedAt
      && new Date(r.expiresAt).getTime() > now
    )
}

export function saveMockInvite(record: MockInviteRecord): void {
  const nowIso = new Date().toISOString()
  const updated = readAll().map(r =>
    r.employeeId === record.employeeId && r.status === 'pending'
      ? { ...r, status: 'revoked' as const, revokedAt: nowIso }
      : r
  )
  writeAll([record, ...updated])
}

export function revokeMockInvite(businessId: EntityId, inviteId: EntityId): void {
  const nowIso = new Date().toISOString()
  writeAll(
    readAll().map(r =>
      r.id === inviteId && r.businessId === businessId
        ? { ...r, status: 'revoked' as const, revokedAt: nowIso }
        : r
    )
  )
}

export function acceptMockInvite(token: string): MockInviteRecord | null {
  const nowIso = new Date().toISOString()
  const rows = readAll()
  const target = rows.find(r => r.token === token)
  if (!target || target.status !== 'pending' || new Date(target.expiresAt).getTime() <= Date.now()) {
    return null
  }
  const accepted: MockInviteRecord = { ...target, status: 'accepted', acceptedAt: nowIso }
  writeAll(rows.map(r => (r.id === target.id ? accepted : r)))
  return accepted
}
