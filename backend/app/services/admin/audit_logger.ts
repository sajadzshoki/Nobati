import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import AdminAuditEvent from '#models/admin_audit_event'
import { newId } from '#utils/id'

const SENSITIVE_KEY_PATTERN =
  /^(password|pass|secret|token|access_?token|refresh_?token|auth|authorization|cookie|otp|code|code_?hash|pin|api_?key|merchant_?id|private_?key|pan|card_?number|cvv)$/i

/**
 * Recursively clones an unknown value and replaces sensitive fields with `[REDACTED]`.
 * Protects `admin_audit_events` from ever storing OTPs, tokens, or credentials.
 */
export function redactSecrets<T>(value: T, depth = 0): T {
  if (value === null || value === undefined || depth > 8) {
    return value
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, depth + 1)) as unknown as T
  }
  if (typeof value === 'object') {
    if (value instanceof Date) return value
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]'
      } else {
        out[k] = redactSecrets(v, depth + 1)
      }
    }
    return out as T
  }
  return value
}

export interface AuditRecordInput {
  actorUserId: string
  action: string
  targetType: string
  targetId: string
  payload?: Record<string, unknown>
  beforeState?: Record<string, unknown> | null
  afterState?: Record<string, unknown> | null
  actorIp?: string | null
  userAgent?: string | null
  requestId?: string | null
}

export interface AuditRequestContext {
  actorIp?: string | null
  userAgent?: string | null
  requestId?: string | null
}

export default class AuditLogger {
  static async record(input: AuditRecordInput, trx?: TransactionClientContract) {
    const recordData = {
      id: newId(),
      actorUserId: input.actorUserId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      payload: redactSecrets(input.payload ?? {}),
      beforeState: input.beforeState ? redactSecrets(input.beforeState) : null,
      afterState: input.afterState ? redactSecrets(input.afterState) : null,
      actorIp: input.actorIp ?? null,
      userAgent: input.userAgent ? input.userAgent.slice(0, 512) : null,
      requestId: input.requestId ?? null,
    }

    if (trx) {
      return AdminAuditEvent.create(recordData, { client: trx })
    }
    return AdminAuditEvent.create(recordData)
  }
}
