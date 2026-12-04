import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import User from '#models/user'

export default class AdminAuditEvent extends BaseModel {
  static table = 'admin_audit_events'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare actorUserId: string

  @column()
  declare action: string

  @column()
  declare targetType: string

  @column()
  declare targetId: string

  @column({
    prepare: (value: Record<string, unknown>) => JSON.stringify(value ?? {}),
    consume: (value: unknown) => (typeof value === 'string' ? JSON.parse(value) : (value ?? {})),
  })
  declare payload: Record<string, unknown>

  @column({
    prepare: (value: Record<string, unknown> | null) =>
      value === null ? null : JSON.stringify(value),
    consume: (value: unknown) =>
      value === null || value === undefined
        ? null
        : typeof value === 'string'
          ? JSON.parse(value)
          : (value as Record<string, unknown>),
  })
  declare beforeState: Record<string, unknown> | null

  @column({
    prepare: (value: Record<string, unknown> | null) =>
      value === null ? null : JSON.stringify(value),
    consume: (value: unknown) =>
      value === null || value === undefined
        ? null
        : typeof value === 'string'
          ? JSON.parse(value)
          : (value as Record<string, unknown>),
  })
  declare afterState: Record<string, unknown> | null

  @column()
  declare actorIp: string | null

  @column()
  declare userAgent: string | null

  @column()
  declare requestId: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @belongsTo(() => User, { foreignKey: 'actorUserId' })
  declare actor: BelongsTo<typeof User>
}
