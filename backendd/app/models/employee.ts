import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column, computed, hasMany, manyToMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany, ManyToMany } from '@adonisjs/lucid/types/relations'
import Business from '#models/business'
import User from '#models/user'
import Service from '#models/service'
import Booking from '#models/booking'
import EmployeeService from '#models/employee_service'
import EmployeeAvailabilityOverride from '#models/employee_availability_override'
import BusinessMember from '#models/business_member'

export type EmployeeStatus = 'active' | 'inactive'

export default class Employee extends BaseModel {
  static table = 'employees'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare businessId: string

  @column()
  declare userId: string | null

  @column()
  declare firstName: string

  @column()
  declare lastName: string

  @column()
  declare title: string | null

  @column()
  declare phone: string | null

  @column()
  declare avatarUrl: string | null

  @column()
  declare status: EmployeeStatus

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  /** Soft delete — Lucid 21 has no SoftDeletes mixin. */
  @column.dateTime()
  declare deletedAt: DateTime | null

  @computed()
  get displayName(): string {
    return [this.firstName, this.lastName].filter(Boolean).join(' ').trim()
  }

  @belongsTo(() => Business)
  declare business: BelongsTo<typeof Business>

  @belongsTo(() => User)
  declare user: BelongsTo<typeof User>

  @hasMany(() => Booking)
  declare bookings: HasMany<typeof Booking>

  @hasMany(() => EmployeeService)
  declare employeeServices: HasMany<typeof EmployeeService>

  @hasMany(() => EmployeeAvailabilityOverride)
  declare availabilityOverrides: HasMany<typeof EmployeeAvailabilityOverride>

  @hasMany(() => BusinessMember)
  declare memberships: HasMany<typeof BusinessMember>

  @manyToMany(() => Service, {
    pivotTable: 'employee_services',
    pivotForeignKey: 'employee_id',
    pivotRelatedForeignKey: 'service_id',
    pivotColumns: ['id', 'business_id'],
    pivotTimestamps: {
      createdAt: true,
      updatedAt: false,
    },
  })
  declare services: ManyToMany<typeof Service>
}
