import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export type DiscountType = 'percent' | 'fixed_toman'
export type DiscountScopeType = 'global' | 'category' | 'business' | 'service'

export default class Discount extends BaseModel {
  static table = 'discounts'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare code: string

  @column()
  declare title: string

  @column()
  declare type: DiscountType

  @column()
  declare value: number

  @column()
  declare maxDiscountToman: number | null

  @column()
  declare minOrderToman: number

  @column()
  declare usageLimitTotal: number | null

  @column()
  declare usageLimitPerUser: number

  @column()
  declare usedCount: number

  @column()
  declare scopeType: DiscountScopeType

  @column()
  declare scopeId: string | null

  @column.dateTime()
  declare startsAt: DateTime | null

  @column.dateTime()
  declare endsAt: DateTime | null

  @column()
  declare isActive: boolean

  @column.dateTime()
  declare deletedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
