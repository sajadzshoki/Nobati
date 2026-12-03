import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import UserActivityEvent, { type ActivityPlatform } from '#models/user_activity_event'
import { newId } from '#utils/id'

export const ALLOWED_CLIENT_EVENTS = [
  'discovery.home_viewed',
  'category.browsed',
  'search.executed',
  'business.viewed',
  'notification.opened',
] as const

export type AllowedClientEvent = (typeof ALLOWED_CLIENT_EVENTS)[number]

const SENSITIVE_META_PATTERN =
  /^(password|secret|token|access_?token|refresh_?token|authorization|cookie|otp|code|code_?hash|pin|api_?key|merchant_?id|authority|pan|card_?number|cvv)$/i

/**
 * Strips any sensitive fields and bounds metadata depth/size before saving
 * into `user_activity_events`.
 */
export function sanitizeActivityMetadata(
  input: Record<string, unknown> | undefined | null,
  depth = 0
): Record<string, unknown> {
  if (!input || typeof input !== 'object' || depth > 4) return {}
  const out: Record<string, unknown> = {}
  const entries = Object.entries(input).slice(0, 25)
  for (const [key, val] of entries) {
    if (SENSITIVE_META_PATTERN.test(key)) continue
    if (val === undefined) continue
    if (val === null || typeof val === 'number' || typeof val === 'boolean') {
      out[key] = val
    } else if (typeof val === 'string') {
      out[key] = val.slice(0, 500)
    } else if (Array.isArray(val)) {
      out[key] = val
        .slice(0, 20)
        .map((item) =>
          typeof item === 'string'
            ? item.slice(0, 120)
            : typeof item === 'number' || typeof item === 'boolean'
              ? item
              : null
        )
        .filter((x) => x !== null)
    } else if (typeof val === 'object') {
      out[key] = sanitizeActivityMetadata(val as Record<string, unknown>, depth + 1)
    }
  }
  return out
}

export interface ActivityEventInput {
  userId?: string | null
  sessionId?: string | null
  eventType: string
  entityType?: string | null
  entityId?: string | null
  metadata?: Record<string, unknown>
  platform?: ActivityPlatform
  appVersion?: string | null
  ipAddress?: string | null
}

export default class ActivityService {
  static async record(input: ActivityEventInput, trx?: TransactionClientContract) {
    const payload = {
      id: newId(),
      userId: input.userId ?? null,
      sessionId: input.sessionId ? input.sessionId.slice(0, 64) : null,
      eventType: input.eventType.slice(0, 64),
      entityType: input.entityType ? input.entityType.slice(0, 64) : null,
      entityId: input.entityId ? input.entityId.slice(0, 64) : null,
      metadata: sanitizeActivityMetadata(input.metadata),
      platform: input.platform ?? 'api',
      appVersion: input.appVersion ? input.appVersion.slice(0, 32) : null,
      ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
    }

    if (trx) {
      return UserActivityEvent.create(payload, { client: trx })
    }
    return UserActivityEvent.create(payload)
  }

  /** Best-effort emitter for secondary telemetry so domain transactions never fail on log write errors. */
  static async recordSafe(input: ActivityEventInput, trx?: TransactionClientContract) {
    try {
      return await this.record(input, trx)
    } catch {
      return null
    }
  }
}
