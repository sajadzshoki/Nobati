import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('users', (table) => {
      table.string('admin_role', 32).nullable()
    })

    this.defer(async (db) => {
      await db
        .from('users')
        .where('is_system_admin', true)
        .whereNull('admin_role')
        .update({ admin_role: 'super_admin' })
    })
  }

  async down() {
    this.schema.alterTable('users', (table) => {
      table.dropColumn('admin_role')
    })
  }
}
