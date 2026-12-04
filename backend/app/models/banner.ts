import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class Banner extends BaseModel {
  static table = 'banners'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare image: string

  @column()
  declare active: boolean

  @column()
  declare title: string | null

  @column()
  declare link: string | null

  @column({ columnName: 'sort_order' })
  declare order: number | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null
}
