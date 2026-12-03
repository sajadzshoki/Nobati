import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Payment from '#models/payment'
import User from '#models/user'

export type RefundActionType = 'note' | 'refund_attempt' | 'gateway_success' | 'gateway_failure'

export default class PaymentRefundAction extends BaseModel {
  static table = 'payment_refund_actions'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare paymentId: string

  @column()
  declare actorUserId: string

  @column()
  declare actionType: RefundActionType

  @column()
  declare note: string | null

  @column({
    prepare: (value: Record<string, unknown> | null) =>
      value === null || value === undefined ? null : JSON.stringify(value),
    consume: (value: unknown) => {
      if (value === null || value === undefined) return null
      return typeof value === 'string' ? JSON.parse(value) : value
    },
  })
  declare gatewayPayload: Record<string, unknown> | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @belongsTo(() => Payment)
  declare payment: BelongsTo<typeof Payment>

  @belongsTo(() => User, { foreignKey: 'actorUserId' })
  declare actor: BelongsTo<typeof User>
}
