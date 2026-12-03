import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'businesses'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id', 26).primary()
      table.string('slug', 120).notNullable().unique()
      table.string('name', 160).notNullable()
      table.string('category_id', 26).notNullable().references('id').inTable('business_categories')
      table.text('description').notNullable().defaultTo('')
      table.string('phone', 20).nullable()
      table.string('city', 80).notNullable()
      table.string('district', 80).notNullable()
      table.string('street', 200).nullable()
      table.decimal('geo_lat', 10, 7).nullable()
      table.decimal('geo_lng', 10, 7).nullable()
      table.string('cover_image_url', 1024).nullable()
      table.string('logo_url', 1024).nullable()
      table.jsonb('gallery').notNullable().defaultTo('[]')
      table.decimal('rating_average', 3, 2).notNullable().defaultTo(0)
      table.integer('rating_count').notNullable().defaultTo(0)
      table.boolean('is_verified').notNullable().defaultTo(false)
      table
        .enum('status', ['active', 'pending_review', 'suspended'], {
          useNative: true,
          enumName: 'business_status',
          existingType: false,
        })
        .notNullable()
        .defaultTo('pending_review')
      table
        .string('owner_user_id', 26)
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT')
      table.string('timezone', 64).notNullable().defaultTo('Asia/Tehran')
      table.integer('concurrent_capacity').notNullable().defaultTo(1)
      table
        .enum('payment_mode', ['online_zarinpal', 'at_venue'], {
          useNative: true,
          enumName: 'business_payment_mode',
          existingType: false,
        })
        .notNullable()
        .defaultTo('online_zarinpal')
      table.integer('cancel_min_minutes_before_start').nullable()
      table.boolean('is_featured').notNullable().defaultTo(false)
      table.boolean('is_popular').notNullable().defaultTo(false)
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()

      table.index(['owner_user_id', 'status'])
      table.index(['status', 'category_id'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS business_status')
    this.schema.raw('DROP TYPE IF EXISTS business_payment_mode')
  }
}
