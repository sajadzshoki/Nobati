import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Align booking.payment_status with payment.status for ops: when a paid
 * booking is cancelled (or capture is unconfirmable), booking may show
 * `needs_refund` so the customer/ops UIs stay consistent.
 */
export default class extends BaseSchema {
  static disableTransactions = true

  async up() {
    this.schema.raw("ALTER TYPE booking_payment_status ADD VALUE IF NOT EXISTS 'needs_refund'")
  }

  async down() {
    // Postgres cannot drop a single enum value safely.
  }
}
