import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Make banner `title` and `sort_order` optional (nullable) and widen `image_url` to TEXT
 * so home carousel banners only require `image` and `active`.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('banners', (table) => {
      table.string('title', 200).nullable().alter()
      table.text('image_url').nullable().alter()
      table.integer('sort_order').nullable().defaultTo(null).alter()
    })
  }

  async down() {
    this.schema.alterTable('banners', (table) => {
      table.string('title', 160).notNullable().alter()
      table.string('image_url', 1024).nullable().alter()
      table.integer('sort_order').notNullable().defaultTo(0).alter()
    })
  }
}
