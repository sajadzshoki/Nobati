import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * System-admin flag on users (distinct from business owner role).
 * Bootstrap via seed / SYSTEM_ADMIN_PHONES — never grant via owner APIs.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('users', (table) => {
      table.boolean('is_system_admin').notNullable().defaultTo(false)
      table.string('avatar_storage_key', 512).nullable()
    })

    this.schema.createTable('admin_audit_events', (table) => {
      table.string('id', 26).primary()
      table
        .string('actor_user_id', 26)
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT')
      table.string('action', 64).notNullable()
      table.string('target_type', 64).notNullable()
      table.string('target_id', 64).notNullable()
      table.jsonb('payload').notNullable().defaultTo('{}')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.index(['target_type', 'target_id'])
      table.index(['actor_user_id', 'created_at'])
    })

    this.schema.createTable('employee_invites', (table) => {
      table.string('id', 26).primary()
      table.string('token', 64).notNullable().unique()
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
      table.string('phone', 11).notNullable()
      table
        .string('invited_by_user_id', 26)
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT')
      table.timestamp('expires_at', { useTz: true }).notNullable()
      table.timestamp('accepted_at', { useTz: true }).nullable()
      table.timestamp('revoked_at', { useTz: true }).nullable()
      table.string('accepted_by_user_id', 26).nullable().references('id').inTable('users')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()
      table.index(['phone', 'expires_at'])
      table.index(['employee_id'])
    })

    this.schema.createTable('payment_refund_actions', (table) => {
      table.string('id', 26).primary()
      table
        .string('payment_id', 26)
        .notNullable()
        .references('id')
        .inTable('payments')
        .onDelete('CASCADE')
      table
        .string('actor_user_id', 26)
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT')
      table.string('action_type', 32).notNullable()
      table.string('note', 500).nullable()
      table.jsonb('gateway_payload').nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.index(['payment_id', 'created_at'])
    })
  }

  async down() {
    this.schema.dropTable('payment_refund_actions')
    this.schema.dropTable('employee_invites')
    this.schema.dropTable('admin_audit_events')
    this.schema.alterTable('users', (table) => {
      table.dropColumn('is_system_admin')
      table.dropColumn('avatar_storage_key')
    })
  }
}
