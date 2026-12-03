import { BaseSchema } from '@adonisjs/lucid/schema'

/** Lightweight job outbox for hold expiry / SMS retry without inventing a full queue product. */
export default class extends BaseSchema {
  protected tableName = 'background_jobs'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id', 26).primary()
      table.string('job_type', 64).notNullable().index()
      table.jsonb('payload').notNullable().defaultTo('{}')
      table
        .enum('status', ['pending', 'processing', 'done', 'failed'], {
          useNative: true,
          enumName: 'background_job_status',
          existingType: false,
        })
        .notNullable()
        .defaultTo('pending')
      table.integer('attempts').notNullable().defaultTo(0)
      table.integer('max_attempts').notNullable().defaultTo(5)
      table.timestamp('run_at', { useTz: true }).notNullable()
      table.text('last_error').nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()

      table.index(['status', 'run_at'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS background_job_status')
  }
}
