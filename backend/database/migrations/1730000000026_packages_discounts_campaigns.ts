import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.createTable('packages', (table) => {
      table.string('id', 36).primary()
      table.string('name', 160).notNullable()
      table.text('description').notNullable().defaultTo('')
      table.integer('price_toman').notNullable().defaultTo(0)
      table.boolean('is_free_grant').notNullable().defaultTo(false)
      table.integer('valid_days').notNullable().defaultTo(30)
      table.integer('included_credits').notNullable().defaultTo(1)
      table.string('scope_category_id', 36).nullable()
      table.string('scope_business_id', 36).nullable()
      table.boolean('is_active').notNullable().defaultTo(true)
      table.timestamp('deleted_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
    })

    this.schema.createTable('user_packages', (table) => {
      table.string('id', 36).primary()
      table.string('user_id', 36).notNullable().references('id').inTable('users').onDelete('CASCADE')
      table
        .string('package_id', 36)
        .notNullable()
        .references('id')
        .inTable('packages')
        .onDelete('RESTRICT')
      table.string('source', 32).notNullable().defaultTo('purchased')
      table.string('campaign_id', 36).nullable()
      table.integer('remaining_uses').notNullable().defaultTo(1)
      table.timestamp('expires_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
      table.index(['user_id', 'expires_at'], 'user_packages_user_expires_idx')
    })

    this.schema.createTable('discounts', (table) => {
      table.string('id', 36).primary()
      table.string('code', 64).notNullable().unique()
      table.string('title', 160).notNullable()
      table.string('type', 24).notNullable() // percent | fixed_toman
      table.integer('value').notNullable()
      table.integer('max_discount_toman').nullable()
      table.integer('min_order_toman').notNullable().defaultTo(0)
      table.integer('usage_limit_total').nullable()
      table.integer('usage_limit_per_user').notNullable().defaultTo(1)
      table.integer('used_count').notNullable().defaultTo(0)
      table.string('scope_type', 24).notNullable().defaultTo('global') // global | category | business | service
      table.string('scope_id', 36).nullable()
      table.timestamp('starts_at').nullable()
      table.timestamp('ends_at').nullable()
      table.boolean('is_active').notNullable().defaultTo(true)
      table.timestamp('deleted_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
    })

    this.schema.createTable('discount_redemptions', (table) => {
      table.string('id', 36).primary()
      table
        .string('discount_id', 36)
        .notNullable()
        .references('id')
        .inTable('discounts')
        .onDelete('RESTRICT')
      table.string('user_id', 36).notNullable().references('id').inTable('users').onDelete('CASCADE')
      table
        .string('booking_id', 36)
        .nullable()
        .references('id')
        .inTable('bookings')
        .onDelete('SET NULL')
      table.integer('discount_amount_toman').notNullable()
      table.timestamp('created_at').notNullable()
      table.index(['discount_id', 'user_id'], 'discount_redemptions_disc_user_idx')
    })

    this.schema.createTable('campaigns', (table) => {
      table.string('id', 36).primary()
      table.string('name', 160).notNullable()
      table.text('description').notNullable().defaultTo('')
      table.jsonb('rule_spec').notNullable().defaultTo('{}')
      table.string('reward_type', 32).notNullable().defaultTo('notification_only')
      table.string('reward_ref_id', 36).nullable()
      table.string('status', 24).notNullable().defaultTo('draft')
      table.boolean('requires_admin_approval').notNullable().defaultTo(true)
      table
        .string('approved_by_user_id', 36)
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')
      table.timestamp('approved_at').nullable()
      table.integer('last_dry_run_count').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
    })

    this.schema.createTable('campaign_executions', (table) => {
      table.string('id', 36).primary()
      table
        .string('campaign_id', 36)
        .notNullable()
        .references('id')
        .inTable('campaigns')
        .onDelete('CASCADE')
      table.string('user_id', 36).notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.string('reward_type', 32).notNullable()
      table.string('reward_ref_id', 36).nullable()
      table.string('status', 24).notNullable().defaultTo('granted')
      table.text('error_message').nullable()
      table.timestamp('created_at').notNullable()
      table.unique(['campaign_id', 'user_id'], 'campaign_executions_unique_user')
    })

    this.schema.alterTable('bookings', (table) => {
      table.string('discount_id', 36).nullable()
      table.integer('discount_amount_toman').notNullable().defaultTo(0)
      table.integer('original_price_toman').nullable()
    })
  }

  async down() {
    this.schema.alterTable('bookings', (table) => {
      table.dropColumn('original_price_toman')
      table.dropColumn('discount_amount_toman')
      table.dropColumn('discount_id')
    })
    this.schema.dropTableIfExists('campaign_executions')
    this.schema.dropTableIfExists('campaigns')
    this.schema.dropTableIfExists('discount_redemptions')
    this.schema.dropTableIfExists('discounts')
    this.schema.dropTableIfExists('user_packages')
    this.schema.dropTableIfExists('packages')
  }
}
