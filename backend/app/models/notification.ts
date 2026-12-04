import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export type NotificationType = 'booking' | 'payment' | 'campaign' | 'system' | 'support'

export default class Notification extends BaseModel {
  static table = 'notifications'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  @column()
  declare type: NotificationType

  @column()
  declare title: string

  @column()
  declare body: string

  @column()
  declare actionUrl: string | null

  @column()
  declare isRead: boolean

  @column.dateTime()
  declare readAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime
}
