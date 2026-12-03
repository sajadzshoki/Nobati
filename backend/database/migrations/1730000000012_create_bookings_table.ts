import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'bookings'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id', 26).primary()
      table
        .string('customer_id', 26)
        .notNullable()
        .references('id')
        .inTable('users')
        .onDelete('RESTRICT')
      table
        .string('business_id', 26)
        .notNullable()
        .references('id')
        .inTable('businesses')
        .onDelete('RESTRICT')
      table
        .string('service_id', 26)
        .notNullable()
        .references('id')
        .inTable('services')
        .onDelete('RESTRICT')
      table
        .string('employee_id', 26)
        .nullable()
        .references('id')
        .inTable('employees')
        .onDelete('SET NULL')
      /** Capacity resource: employee id or literal `business` for unassigned. */
      table.string('resource_key', 64).notNullable()
      table.timestamp('start_at', { useTz: true }).notNullable()
      table.timestamp('end_at', { useTz: true }).notNullable()
      table
        .enum('status', ['pending', 'confirmed', 'cancelled', 'completed', 'no_show'], {
          useNative: true,
          enumName: 'booking_status',
          existingType: false,
        })
        .notNullable()
        .defaultTo('pending')
      table
        .enum('payment_status', ['unpaid', 'pending', 'paid', 'failed', 'refunded', 'expired'], {
          useNative: true,
          enumName: 'booking_payment_status',
          existingType: false,
        })
        .notNullable()
        .defaultTo('unpaid')
      table.integer('price_toman').notNullable()
      table.string('service_name_snapshot', 160).notNullable()
      table.integer('service_duration_snapshot').notNullable()
      table.string('employee_name_snapshot', 160).nullable()
      table.text('notes').nullable()
      table
        .enum('cancelled_by', ['customer', 'business', 'employee', 'system'], {
          useNative: true,
          enumName: 'booking_cancelled_by',
          existingType: false,
        })
        .nullable()
      table.string('cancellation_reason', 300).nullable()
      table.timestamp('hold_expires_at', { useTz: true }).nullable()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).nullable()

      table.index(['customer_id', 'start_at'])
      table.index(['business_id', 'start_at', 'status'])
      table.index(['business_id', 'employee_id', 'start_at'])
      table.index(['business_id', 'resource_key', 'start_at', 'status'])
      table.index(['service_id'])
      table.index(['status', 'hold_expires_at'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
    this.schema.raw('DROP TYPE IF EXISTS booking_status')
    this.schema.raw('DROP TYPE IF EXISTS booking_payment_status')
    this.schema.raw('DROP TYPE IF EXISTS booking_cancelled_by')
  }
}
