import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Promotional banners for the Home screen carousel.
 * Required: `image` and `active`. Optional: `title`, `link`, `order`.
 */
export default class extends BaseSchema {
  protected tableName = 'banners'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id', 26).primary()
      table.text('image').notNullable()
      table.boolean('active').notNullable().defaultTo(true)
      table.string('title', 200).nullable()
      table.string('link', 500).nullable()
      table.integer('sort_order').nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()
      table.index(['active', 'sort_order'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
