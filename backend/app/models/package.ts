import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class Package extends BaseModel {
  static table = 'packages'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare name: string

  @column()
  declare description: string

  @column()
  declare priceToman: number

  @column()
  declare isFreeGrant: boolean

  @column()
  declare validDays: number

  @column()
  declare includedCredits: number

  @column()
  declare scopeCategoryId: string | null

  @column()
  declare scopeBusinessId: string | null

  @column()
  declare isActive: boolean

  @column.dateTime()
  declare deletedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
