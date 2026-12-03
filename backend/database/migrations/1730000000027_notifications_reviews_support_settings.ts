import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.createTable('notifications', (table) => {
      table.string('id', 36).primary()
      table.string('user_id', 36).notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.string('type', 32).notNullable().defaultTo('system')
      table.string('title', 160).notNullable()
      table.text('body').notNullable()
      table.string('action_url', 512).nullable()
      table.boolean('is_read').notNullable().defaultTo(false)
      table.timestamp('read_at').nullable()
      table.timestamp('created_at').notNullable()
      table.index(['user_id', 'is_read', 'created_at'], 'notifications_user_read_idx')
    })

    this.schema.createTable('reviews', (table) => {
      table.string('id', 36).primary()
      table
        .string('business_id', 36)
        .notNullable()
        .references('id')
        .inTable('businesses')
        .onDelete('CASCADE')
      table.string('user_id', 36).notNullable().references('id').inTable('users').onDelete('CASCADE')
      table
        .string('booking_id', 36)
        .nullable()
        .references('id')
        .inTable('bookings')
        .onDelete('SET NULL')
      table.integer('rating').notNullable()
      table.text('comment').notNullable().defaultTo('')
      table.string('status', 24).notNullable().defaultTo('pending') // pending | approved | rejected
      table
        .string('moderated_by_user_id', 36)
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')
      table.timestamp('moderated_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
      table.index(['business_id', 'status', 'created_at'], 'reviews_biz_status_idx')
    })

    this.schema.createTable('support_tickets', (table) => {
      table.string('id', 36).primary()
      table.string('user_id', 36).notNullable().references('id').inTable('users').onDelete('CASCADE')
      table.string('subject', 200).notNullable()
      table.string('category', 32).notNullable().defaultTo('other')
      table.text('message').notNullable()
      table.string('status', 24).notNullable().defaultTo('open') // open | in_progress | resolved | closed
      table
        .string('assigned_admin_id', 36)
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')
      table.text('admin_reply').nullable()
      table.timestamp('replied_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
      table.index(['user_id', 'created_at'], 'support_tickets_user_idx')
      table.index(['status', 'created_at'], 'support_tickets_status_idx')
    })

    this.schema.createTable('banners', (table) => {
      table.string('id', 36).primary()
      table.string('title', 160).notNullable()
      table.string('subtitle', 320).nullable()
      table.string('image_url', 1024).nullable()
      table.string('link_url', 512).nullable()
      table.string('placement', 32).notNullable().defaultTo('home_top')
      table.integer('sort_order').notNullable().defaultTo(0)
      table.boolean('is_active').notNullable().defaultTo(true)
      table.timestamp('starts_at').nullable()
      table.timestamp('ends_at').nullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
    })

    this.schema.createTable('platform_settings', (table) => {
      table.string('key', 96).primary()
      table.jsonb('value_json').notNullable().defaultTo('{}')
      table.string('description', 320).nullable()
      table
        .string('updated_by_user_id', 36)
        .nullable()
        .references('id')
        .inTable('users')
        .onDelete('SET NULL')
      table.timestamp('updated_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTableIfExists('platform_settings')
    this.schema.dropTableIfExists('banners')
    this.schema.dropTableIfExists('support_tickets')
    this.schema.dropTableIfExists('reviews')
    this.schema.dropTableIfExists('notifications')
  }
}
