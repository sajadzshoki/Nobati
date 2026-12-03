import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column, hasMany, hasOne } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany, HasOne } from '@adonisjs/lucid/types/relations'
import User from '#models/user'
import BusinessCategory from '#models/business_category'
import Service from '#models/service'
import Employee from '#models/employee'
import Booking from '#models/booking'
import BusinessMember from '#models/business_member'
import BusinessAvailability from '#models/business_availability'
import Favorite from '#models/favorite'
import EmployeeAvailabilityOverride from '#models/employee_availability_override'

export type BusinessStatus = 'active' | 'pending_review' | 'suspended'
export type BusinessPaymentMode = 'online_zarinpal' | 'at_venue'

export default class Business extends BaseModel {
  static table = 'businesses'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare slug: string

  @column()
  declare name: string

  @column()
  declare categoryId: string

  @column()
  declare description: string

  @column()
  declare phone: string | null

  @column()
  declare city: string

  @column()
  declare district: string

  @column()
  declare street: string | null

  @column()
  declare geoLat: string | null

  @column()
  declare geoLng: string | null

  @column()
  declare coverImageUrl: string | null

  @column()
  declare logoUrl: string | null

  // `pg` serializes a bare JS array bind param using Postgres array-literal
  // syntax (not JSON) unless a column `prepare` says otherwise, which turns
  // an empty gallery into the jsonb object `{}` instead of `[]` — the same
  // bug fixed for `business_availability.days` / `employee_availability_
  // overrides.days`. Force JSON in both directions here too.
  @column({
    prepare: (value: unknown) => JSON.stringify(value ?? []),
    consume: (value: unknown) => (typeof value === 'string' ? JSON.parse(value) : value),
  })
  declare gallery: unknown

  @column()
  declare ratingAverage: string

  @column()
  declare ratingCount: number

  @column()
  declare isVerified: boolean

  @column()
  declare status: BusinessStatus

  @column()
  declare ownerUserId: string

  @column()
  declare timezone: string

  @column()
  declare concurrentCapacity: number

  @column()
  declare paymentMode: BusinessPaymentMode

  @column()
  declare cancelMinMinutesBeforeStart: number | null

  @column()
  declare isFeatured: boolean

  @column()
  declare isPopular: boolean

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  /** Soft delete — Lucid 21 has no SoftDeletes mixin. */
  @column.dateTime()
  declare deletedAt: DateTime | null

  @belongsTo(() => User, { foreignKey: 'ownerUserId' })
  declare owner: BelongsTo<typeof User>

  @belongsTo(() => BusinessCategory, { foreignKey: 'categoryId' })
  declare category: BelongsTo<typeof BusinessCategory>

  @hasMany(() => Service)
  declare services: HasMany<typeof Service>

  @hasMany(() => Employee)
  declare employees: HasMany<typeof Employee>

  @hasMany(() => Booking)
  declare bookings: HasMany<typeof Booking>

  @hasMany(() => BusinessMember)
  declare members: HasMany<typeof BusinessMember>

  @hasOne(() => BusinessAvailability)
  declare availability: HasOne<typeof BusinessAvailability>

  @hasMany(() => EmployeeAvailabilityOverride)
  declare employeeAvailabilityOverrides: HasMany<typeof EmployeeAvailabilityOverride>

  @hasMany(() => Favorite)
  declare favorites: HasMany<typeof Favorite>
}
