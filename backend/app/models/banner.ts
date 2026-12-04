import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export type BannerPlacement = 'home_top' | 'home_mid' | 'search'

export default class Banner extends BaseModel {
  static table = 'banners'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare title: string | null

  @column()
  declare subtitle: string | null

  @column()
  declare imageUrl: string | null

  @column()
  declare linkUrl: string | null

  @column()
  declare placement: BannerPlacement

  @column()
  declare sortOrder: number | null

  @column()
  declare isActive: boolean

  @column.dateTime()
  declare startsAt: DateTime | null

  @column.dateTime()
  declare endsAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
