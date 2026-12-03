import { DateTime } from 'luxon'
import { BaseModel, column, computed, hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import { DbAccessTokensProvider } from '@adonisjs/auth/access_tokens'
import Business from '#models/business'
import BusinessMember from '#models/business_member'
import Booking from '#models/booking'
import Favorite from '#models/favorite'
import Employee from '#models/employee'

export type AdminRole = 'super_admin' | 'ops_support' | 'finance_ops' | 'moderator'
export type UserStatus = 'active' | 'inactive' | 'suspended'

/** Derived at request time — never a DB column (see BACKEND-DESIGN §2.3). */
export type UserCapability =
  | { kind: 'customer' }
  | { kind: 'owner'; businessId: string }
  | { kind: 'employee'; businessId: string; employeeId: string }
  | { kind: 'admin'; role: AdminRole }

export default class User extends BaseModel {
  static table = 'users'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare registrationSeq: number

  @column()
  declare phone: string

  @column()
  declare email: string | null

  @column()
  declare firstName: string | null

  @column()
  declare lastName: string | null

  @column()
  declare avatarUrl: string | null

  /** Object-storage key for the current avatar (reliable cleanup vs URL parsing). */
  @column()
  declare avatarStorageKey: string | null

  /** Distinct from business-owner capability — never set via owner APIs. */
  @column()
  declare isSystemAdmin: boolean

  @column()
  declare adminRole: AdminRole | null

  @column()
  declare status: UserStatus

  @column()
  declare statusReason: string | null

  @column.dateTime()
  declare suspendedAt: DateTime | null

  @column.dateTime()
  declare lastLoginAt: DateTime | null

  @column()
  declare marketingOptIn: boolean

  @column.dateTime()
  declare marketingConsentAt: DateTime | null

  @column.dateTime()
  declare deletedAt: DateTime | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  /** Set by auth/profile services before serialize; not persisted. */
  $capabilities: UserCapability[] = [{ kind: 'customer' }]

  @computed()
  get capabilities(): UserCapability[] {
    return this.$capabilities
  }

  @hasMany(() => Business, { foreignKey: 'ownerUserId' })
  declare ownedBusinesses: HasMany<typeof Business>

  @hasMany(() => BusinessMember)
  declare memberships: HasMany<typeof BusinessMember>

  @hasMany(() => Booking, { foreignKey: 'customerId' })
  declare bookings: HasMany<typeof Booking>

  @hasMany(() => Favorite)
  declare favorites: HasMany<typeof Favorite>

  @hasMany(() => Employee)
  declare employeeProfiles: HasMany<typeof Employee>

  static accessTokens = DbAccessTokensProvider.forModel(User)
}
