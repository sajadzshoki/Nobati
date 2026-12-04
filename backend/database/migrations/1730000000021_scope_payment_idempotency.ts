import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'payments'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropUnique(['idempotency_key'])
      table.unique(['user_id', 'idempotency_key'], 'payments_user_id_idempotency_key_unique')
    })

    this.schema.raw(`
      CREATE UNIQUE INDEX payments_one_active_per_booking
      ON payments (booking_id)
      WHERE status IN ('initiated', 'redirecting')
    `)

    this.schema.raw(`
      CREATE UNIQUE INDEX payments_one_paid_per_booking
      ON payments (booking_id)
      WHERE status = 'paid'
    `)
  }

  async down() {
    this.schema.raw('DROP INDEX IF EXISTS payments_one_paid_per_booking')
    this.schema.raw('DROP INDEX IF EXISTS payments_one_active_per_booking')

    this.schema.alterTable(this.tableName, (table) => {
      table.dropUnique(['user_id', 'idempotency_key'], 'payments_user_id_idempotency_key_unique')
      table.unique(['idempotency_key'])
    })
  }
}
