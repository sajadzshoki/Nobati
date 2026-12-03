import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column, hasMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import Business from '#models/business'

export default class BusinessCategory extends BaseModel {
  static table = 'business_categories'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare slug: string

  @column()
  declare name: string

  @column()
  declare icon: string

  @column()
  declare sortOrder: number

  @column()
  declare parentId: string | null

  @column()
  declare isActive: boolean

  @column()
  declare imageUrl: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @column.dateTime()
  declare deletedAt: DateTime | null

  @belongsTo(() => BusinessCategory, { foreignKey: 'parentId' })
  declare parent: BelongsTo<typeof BusinessCategory>

  @hasMany(() => BusinessCategory, { foreignKey: 'parentId' })
  declare children: HasMany<typeof BusinessCategory>

  @hasMany(() => Business)
  declare businesses: HasMany<typeof Business>
}
