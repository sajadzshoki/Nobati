import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export type UserPackageSource = 'purchased' | 'campaign_grant' | 'admin_grant'

export default class UserPackage extends BaseModel {
  static table = 'user_packages'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  @column()
  declare packageId: string

  @column()
  declare source: UserPackageSource

  @column()
  declare campaignId: string | null

  @column()
  declare remainingUses: number

  @column.dateTime()
  declare expiresAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
