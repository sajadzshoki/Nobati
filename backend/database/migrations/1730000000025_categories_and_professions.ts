import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('business_categories', (table) => {
      table
        .string('parent_id', 26)
        .nullable()
        .references('id')
        .inTable('business_categories')
        .onDelete('SET NULL')
      table.boolean('is_active').notNullable().defaultTo(true)
      table.string('image_url', 1024).nullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()
      table.index(['is_active', 'sort_order'])
      table.index(['parent_id'])
    })

    this.schema.createTable('professions', (table) => {
      table.string('id', 26).primary()
      table.string('slug', 120).notNullable().unique()
      table.string('name', 120).notNullable()
      table.text('description').notNullable().defaultTo('')
      table.boolean('is_active').notNullable().defaultTo(true)
      table.integer('sort_order').notNullable().defaultTo(0)
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()
      table.timestamp('deleted_at', { useTz: true }).nullable()
      table.index(['is_active', 'sort_order'])
    })

    this.schema.createTable('category_professions', (table) => {
      table.string('id', 26).primary()
      table
        .string('category_id', 26)
        .notNullable()
        .references('id')
        .inTable('business_categories')
        .onDelete('CASCADE')
      table
        .string('profession_id', 26)
        .notNullable()
        .references('id')
        .inTable('professions')
        .onDelete('CASCADE')
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.unique(['category_id', 'profession_id'])
    })
  }

  async down() {
    this.schema.dropTable('category_professions')
    this.schema.dropTable('professions')
    this.schema.alterTable('business_categories', (table) => {
      table.dropColumn('deleted_at')
      table.dropColumn('image_url')
      table.dropColumn('is_active')
      table.dropColumn('parent_id')
    })
  }
}
