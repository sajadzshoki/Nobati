import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'employee_services'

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
      table
        .string('service_id', 26)
        .notNullable()
        .references('id')
        .inTable('services')
        .onDelete('CASCADE')
      table.timestamp('created_at', { useTz: true }).notNullable()

      table.unique(['employee_id', 'service_id'])
      table.index(['business_id', 'service_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
