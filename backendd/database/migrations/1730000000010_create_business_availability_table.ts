import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'business_availability'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id', 26).primary()
      table
        .string('business_id', 26)
        .notNullable()
        .unique()
        .references('id')
        .inTable('businesses')
        .onDelete('CASCADE')
      table.string('timezone', 64).notNullable().defaultTo('Asia/Tehran')
      table.jsonb('days').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
