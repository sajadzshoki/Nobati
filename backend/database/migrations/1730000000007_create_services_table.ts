import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'services'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id', 26).primary()
      table
        .string('business_id', 26)
        .notNullable()
        .references('id')
        .inTable('businesses')
        .onDelete('CASCADE')
      table.string('name', 120).notNullable()
      table.text('description').nullable()
      table.integer('price_toman').notNullable()
      table.integer('duration_minutes').notNullable()
      table
        .enum('status', ['active', 'inactive'], {
          useNative: true,
          enumName: 'service_status',
          existingType: false,
        })
        .notNullable()
        .defaultTo('active')
      table
        .enum('payment_mode', ['online_zarinpal', 'at_venue', 'inherit'], {
          useNative: true,
          enumName: 'service_payment_mode',
          existingType: false,
        })
        .notNullable()
        .defaultTo('inherit')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()

      table.index(['business_id', 'status'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS service_status')
    this.schema.raw('DROP TYPE IF EXISTS service_payment_mode')
  }
}
