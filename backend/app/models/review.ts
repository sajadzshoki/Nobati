import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export type ReviewStatus = 'pending' | 'approved' | 'rejected'

export default class Review extends BaseModel {
  static table = 'reviews'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare businessId: string

  @column()
  declare userId: string

  @column()
  declare bookingId: string | null

  @column()
  declare rating: number

  @column()
  declare comment: string

  @column()
  declare status: ReviewStatus

  @column()
  declare moderatedByUserId: string | null

  @column.dateTime()
  declare moderatedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
