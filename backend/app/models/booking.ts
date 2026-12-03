import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column, hasMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import User from '#models/user'
import Business from '#models/business'
import Service from '#models/service'
import Employee from '#models/employee'
import Payment from '#models/payment'
import BookingEvent from '#models/booking_event'

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed' | 'no_show'
export type BookingPaymentStatus =
  'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded' | 'expired' | 'needs_refund'
export type BookingCancelledBy = 'customer' | 'business' | 'employee' | 'system'

export default class Booking extends BaseModel {
  static table = 'bookings'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare customerId: string

  @column()
  declare businessId: string

  @column()
  declare serviceId: string

  @column()
  declare employeeId: string | null

  @column()
  declare resourceKey: string

  @column.dateTime()
  declare startAt: DateTime

  @column.dateTime()
  declare endAt: DateTime

  @column()
  declare status: BookingStatus

  @column()
  declare paymentStatus: BookingPaymentStatus

  @column()
  declare priceToman: number

  @column()
  declare discountId: string | null

  @column()
  declare discountAmountToman: number

  @column()
  declare originalPriceToman: number | null

  @column()
  declare serviceNameSnapshot: string

  @column()
  declare serviceDurationSnapshot: number

  @column()
  declare employeeNameSnapshot: string | null

  @column()
  declare notes: string | null

  @column()
  declare cancelledBy: BookingCancelledBy | null

  @column()
  declare cancellationReason: string | null

  @column.dateTime()
  declare holdExpiresAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @belongsTo(() => User, { foreignKey: 'customerId' })
  declare customer: BelongsTo<typeof User>

  @belongsTo(() => Business)
  declare business: BelongsTo<typeof Business>

  @belongsTo(() => Service)
  declare service: BelongsTo<typeof Service>

  @belongsTo(() => Employee)
  declare employee: BelongsTo<typeof Employee>

  @hasMany(() => Payment)
  declare payments: HasMany<typeof Payment>

  @hasMany(() => BookingEvent)
  declare events: HasMany<typeof BookingEvent>
}
