import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'payment_events'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id', 26).primary()
      table
        .string('payment_id', 26)
        .notNullable()
        .references('id')
        .inTable('payments')
        .onDelete('CASCADE')
      table.string('event_type', 64).notNullable()
      table.string('idempotency_key', 128).notNullable().unique()
      table.jsonb('payload').notNullable().defaultTo('{}')
      table.timestamp('created_at', { useTz: true }).notNullable()

      table.index(['payment_id', 'created_at'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
