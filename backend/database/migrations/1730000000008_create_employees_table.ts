import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'employees'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id', 26).primary()
      table
        .string('business_id', 26)
        .notNullable()
        .references('id')
        .inTable('businesses')
        .onDelete('CASCADE')
      table.string('user_id', 26).nullable().references('id').inTable('users').onDelete('SET NULL')
      table.string('first_name', 64).notNullable()
      table.string('last_name', 64).notNullable()
      table.string('title', 80).nullable()
      table.string('phone', 20).nullable()
      table.string('avatar_url', 1024).nullable()
      table
        .enum('status', ['active', 'inactive'], {
          useNative: true,
          enumName: 'employee_status',
          existingType: false,
        })
        .notNullable()
        .defaultTo('active')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()

      table.index(['business_id', 'status'])
      table.index(['user_id'])
    })

    this.schema.alterTable('business_members', (table) => {
      table.foreign('employee_id').references('id').inTable('employees').onDelete('SET NULL')
    })
  }

  async down() {
    this.schema.alterTable('business_members', (table) => {
      table.dropForeign(['employee_id'])
    })
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS employee_status')
  }
}
