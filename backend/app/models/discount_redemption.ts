import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class DiscountRedemption extends BaseModel {
  static table = 'discount_redemptions'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare discountId: string

  @column()
  declare userId: string

  @column()
  declare bookingId: string | null

  @column()
  declare discountAmountToman: number

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime
}
