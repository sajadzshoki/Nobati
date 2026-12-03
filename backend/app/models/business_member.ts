import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Business from '#models/business'
import User from '#models/user'
import Employee from '#models/employee'

export type BusinessMemberRole = 'owner' | 'employee'

export default class BusinessMember extends BaseModel {
  static table = 'business_members'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare businessId: string

  @column()
  declare userId: string

  @column()
  declare role: BusinessMemberRole

  @column()
  declare employeeId: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @belongsTo(() => Business)
  declare business: BelongsTo<typeof Business>

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @belongsTo(() => Employee)
  declare employee: BelongsTo<typeof Employee>
}
