import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'payments'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id', 26).primary()
      table
        .string('booking_id', 26)
        .notNullable()
        .references('id')
        .inTable('bookings')
        .onDelete('CASCADE')
      table
        .string('user_id', 26)
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT')
      table.integer('amount_toman').notNullable()
      table.integer('amount_rial').notNullable()
      table.string('authority', 64).notNullable().unique()
      table.string('ref_id', 64).nullable()
      table
        .enum(
          'status',
          ['initiated', 'redirecting', 'paid', 'failed', 'cancelled', 'expired', 'refunded'],
          {
            useNative: true,
            enumName: 'payment_status',
            existingType: false,
          }
        )
        .notNullable()
        .defaultTo('initiated')
      table.string('gateway', 32).notNullable().defaultTo('zarinpal')
      table.string('idempotency_key', 64).notNullable().unique()
      table.timestamp('paid_at', { useTz: true }).nullable()
      table.timestamp('expires_at', { useTz: true }).notNullable()
      table.jsonb('metadata').notNullable().defaultTo('{}')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()

      table.index(['booking_id'])
      table.index(['user_id', 'status'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS payment_status')
  }
}
