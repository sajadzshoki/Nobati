import { DateTime } from 'luxon'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export type TicketCategory = 'booking' | 'payment' | 'account' | 'business' | 'other'
export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'

export default class SupportTicket extends BaseModel {
  static table = 'support_tickets'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  @column()
  declare subject: string

  @column()
  declare category: TicketCategory

  @column()
  declare message: string

  @column()
  declare status: TicketStatus

  @column()
  declare assignedAdminId: string | null

  @column()
  declare adminReply: string | null

  @column.dateTime()
  declare repliedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime
}
