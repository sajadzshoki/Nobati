import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import BusinessCategory from '#models/business_category'
import Profession from '#models/profession'

export default class CategoryProfession extends BaseModel {
  static table = 'category_professions'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare categoryId: string

  @column()
  declare professionId: string

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @belongsTo(() => BusinessCategory, { foreignKey: 'categoryId' })
  declare category: BelongsTo<typeof BusinessCategory>

  @belongsTo(() => Profession, { foreignKey: 'professionId' })
  declare profession: BelongsTo<typeof Profession>
}
