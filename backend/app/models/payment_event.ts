import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Payment from '#models/payment'

export default class PaymentEvent extends BaseModel {
  static table = 'payment_events'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare paymentId: string

  @column()
  declare eventType: string

  @column()
  declare idempotencyKey: string

  @column()
  declare payload: unknown

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @belongsTo(() => Payment)
  declare payment: BelongsTo<typeof Payment>
}
