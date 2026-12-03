import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.raw('ALTER TABLE users ADD COLUMN registration_seq BIGSERIAL NOT NULL UNIQUE')

    this.schema.alterTable('users', (table) => {
      table.string('email', 255).nullable().unique()
      table.string('status', 16).notNullable().defaultTo('active')
      table.string('status_reason', 500).nullable()
      table.timestamp('suspended_at', { useTz: true }).nullable()
      table.timestamp('last_login_at', { useTz: true }).nullable()
      table.boolean('marketing_opt_in').notNullable().defaultTo(false)
      table.timestamp('marketing_consent_at', { useTz: true }).nullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()
      table.index(['status', 'created_at'])
    })

    this.schema.createTable('user_activity_events', (table) => {
      table.string('id', 26).primary()
      table.string('user_id', 26).nullable().references('id').inTable('users').onDelete('SET NULL')
      table.string('session_id', 64).nullable()
      table.string('event_type', 64).notNullable()
      table.string('entity_type', 64).nullable()
      table.string('entity_id', 64).nullable()
      table.jsonb('metadata').notNullable().defaultTo('{}')
      table.string('platform', 16).notNullable().defaultTo('api')
      table.string('app_version', 32).nullable()
      table.string('ip_address', 64).nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.index(['user_id', 'created_at'])
      table.index(['event_type', 'created_at'])
      table.index(['entity_type', 'entity_id'])
    })
  }

  async down() {
    this.schema.dropTable('user_activity_events')
    this.schema.alterTable('users', (table) => {
      table.dropColumn('deleted_at')
      table.dropColumn('marketing_consent_at')
      table.dropColumn('marketing_opt_in')
      table.dropColumn('last_login_at')
      table.dropColumn('suspended_at')
      table.dropColumn('status_reason')
      table.dropColumn('status')
      table.dropColumn('email')
      table.dropColumn('registration_seq')
    })
  }
}
