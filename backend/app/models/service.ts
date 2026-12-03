import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column, hasMany, manyToMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany, ManyToMany } from '@adonisjs/lucid/types/relations'
import Business from '#models/business'
import Employee from '#models/employee'
import Booking from '#models/booking'
import EmployeeService from '#models/employee_service'

export type ServiceStatus = 'active' | 'inactive'
export type ServicePaymentMode = 'online_zarinpal' | 'at_venue' | 'inherit'

export default class Service extends BaseModel {
  static table = 'services'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare businessId: string

  @column()
  declare name: string

  @column()
  declare description: string | null

  @column()
  declare priceToman: number

  @column()
  declare durationMinutes: number

  @column()
  declare status: ServiceStatus

  @column()
  declare paymentMode: ServicePaymentMode

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  /** Soft delete — Lucid 21 has no SoftDeletes mixin. */
  @column.dateTime()
  declare deletedAt: DateTime | null

  @belongsTo(() => Business)
  declare business: BelongsTo<typeof Business>

  @hasMany(() => Booking)
  declare bookings: HasMany<typeof Booking>

  @hasMany(() => EmployeeService)
  declare employeeServices: HasMany<typeof EmployeeService>

  @manyToMany(() => Employee, {
    pivotTable: 'employee_services',
    pivotForeignKey: 'service_id',
    pivotRelatedForeignKey: 'employee_id',
    pivotColumns: ['id', 'business_id'],
    pivotTimestamps: {
      createdAt: true,
      updatedAt: false,
    },
  })
  declare employees: ManyToMany<typeof Employee>
}
