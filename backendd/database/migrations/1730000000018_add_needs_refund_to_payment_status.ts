import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Adds `needs_refund` to the `payment_status` enum: gateway confirmed the
 * money was captured but the booking could no longer be confirmed (hold
 * expired / cancelled / not pending). Postgres requires `ALTER TYPE ... ADD
 * VALUE` to run outside a transaction block, hence `disableTransactions`.
 */
export default class extends BaseSchema {
  static disableTransactions = true

  async up() {
    this.schema.raw("ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'needs_refund'")
  }

  async down() {
    // Postgres cannot drop a single enum value — a no-op keeps rollbacks
    // safe; recreating the type would require rewriting the `payments` table.
  }
}
