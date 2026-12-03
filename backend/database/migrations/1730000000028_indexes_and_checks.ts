import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * U-46: Composite indexes and Postgres CHECK constraints for data integrity and
 * query performance across high-traffic booking & OTP paths.
 */
export default class extends BaseSchema {
  async up() {
    // Composite indexes (IF NOT EXISTS keeps re-runs idempotent)
    await this.db.rawQuery(
      'CREATE INDEX IF NOT EXISTS idx_bookings_biz_start_status ON bookings (business_id, start_at, status)'
    )
    await this.db.rawQuery(
      'CREATE INDEX IF NOT EXISTS idx_bookings_customer_start ON bookings (customer_id, start_at)'
    )
    await this.db.rawQuery(
      'CREATE INDEX IF NOT EXISTS idx_otp_challenges_phone_created ON otp_challenges (phone, created_at)'
    )

    // CHECK constraints (Postgres does not support ADD CONSTRAINT IF NOT EXISTS; guard via duplicate_object)
    await this.db.rawQuery(`
      DO $$ BEGIN
        ALTER TABLE businesses ADD CONSTRAINT chk_businesses_capacity_pos CHECK (concurrent_capacity >= 1);
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `)
    await this.db.rawQuery(`
      DO $$ BEGIN
        ALTER TABLE bookings ADD CONSTRAINT chk_bookings_time_order CHECK (start_at < end_at);
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `)
    await this.db.rawQuery(`
      DO $$ BEGIN
        ALTER TABLE bookings ADD CONSTRAINT chk_bookings_price_nonneg CHECK (price_toman >= 0);
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `)
    await this.db.rawQuery(`
      DO $$ BEGIN
        ALTER TABLE services ADD CONSTRAINT chk_services_price_nonneg CHECK (price_toman >= 0);
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `)
    await this.db.rawQuery(`
      DO $$ BEGIN
        ALTER TABLE services ADD CONSTRAINT chk_services_duration_pos CHECK (duration_minutes > 0);
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `)
  }

  async down() {
    await this.db.rawQuery(
      'ALTER TABLE services DROP CONSTRAINT IF EXISTS chk_services_duration_pos'
    )
    await this.db.rawQuery(
      'ALTER TABLE services DROP CONSTRAINT IF EXISTS chk_services_price_nonneg'
    )
    await this.db.rawQuery(
      'ALTER TABLE bookings DROP CONSTRAINT IF EXISTS chk_bookings_price_nonneg'
    )
    await this.db.rawQuery('ALTER TABLE bookings DROP CONSTRAINT IF EXISTS chk_bookings_time_order')
    await this.db.rawQuery(
      'ALTER TABLE businesses DROP CONSTRAINT IF EXISTS chk_businesses_capacity_pos'
    )
    await this.db.rawQuery('DROP INDEX IF EXISTS idx_otp_challenges_phone_created')
    await this.db.rawQuery('DROP INDEX IF EXISTS idx_bookings_customer_start')
    await this.db.rawQuery('DROP INDEX IF EXISTS idx_bookings_biz_start_status')
  }
}
