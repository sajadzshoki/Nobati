import { DateTime } from 'luxon'
import { BaseModel, belongsTo, column } from '@adonisjs/lucid/orm'
import type { BelongsTo } from '@adonisjs/lucid/types/relations'
import Business from '#models/business'

export default class BusinessAvailability extends BaseModel {
  static table = 'business_availability'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare businessId: string

  @column()
  declare timezone: string

  /**
   * `days` is `jsonb`. `pg` serializes a bound JS *array* parameter as a
   * Postgres array literal (`{...}`), not JSON — so without an explicit
   * `prepare`, inserting/updating a non-empty array 500s with "invalid
   * input syntax for type json". `consume` mirrors it back on read in case
   * the driver ever hands back a raw string instead of a parsed value.
   */
  @column({
    prepare: (value: unknown) => JSON.stringify(value),
    consume: (value: unknown) => (typeof value === 'string' ? JSON.parse(value) : value),
  })
  declare days: unknown

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  @belongsTo(() => Business)
  declare business: BelongsTo<typeof Business>
}
