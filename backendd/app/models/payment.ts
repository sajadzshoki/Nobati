import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column, hasMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import Booking from '#models/booking'
import User from '#models/user'
import PaymentEvent from '#models/payment_event'

export type PaymentStatus =
  | 'initiated'
  | 'redirecting'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'expired'
  | 'refunded'
  /** Gateway confirmed capture but the booking could no longer be confirmed
   *  (hold expired / cancelled / not pending) — money is real, ops must
   *  manually refund. See docs/API-IMPLEMENTATION.md. */
  | 'needs_refund'

export default class Payment extends BaseModel {
  static table = 'payments'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare bookingId: string

  @column()
  declare userId: string

  @column()
  declare amountToman: number

  @column()
  declare amountRial: number

  @column()
  declare authority: string

  @column()
  declare refId: string | null

  @column()
  declare status: PaymentStatus

  @column()
  declare gateway: string

  @column()
  declare idempotencyKey: string

  @column.dateTime()
  declare paidAt: DateTime | null

  @column.dateTime()
  declare expiresAt: DateTime

  @column()
  declare metadata: unknown

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @belongsTo(() => Booking)
  declare booking: BelongsTo<typeof Booking>

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @hasMany(() => PaymentEvent)
  declare events: HasMany<typeof PaymentEvent>
}
