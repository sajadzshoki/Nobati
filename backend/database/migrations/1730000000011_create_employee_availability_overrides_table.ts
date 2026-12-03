import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'employee_availability_overrides'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id', 26).primary()
      table
        .string('business_id', 26)
        .notNullable()
        .references('id')
        .inTable('businesses')
        .onDelete('CASCADE')
      table
        .string('employee_id', 26)
        .notNullable()
        .references('id')
        .inTable('employees')
        .onDelete('CASCADE')
      table.jsonb('days').notNullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()

      table.unique(['business_id', 'employee_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
