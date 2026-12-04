import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('admin_audit_events', (table) => {
      table.jsonb('before_state').nullable()
      table.jsonb('after_state').nullable()
      table.string('actor_ip', 64).nullable()
      table.string('user_agent', 512).nullable()
      table.string('request_id', 64).nullable()
    })

    this.schema.raw(`
      CREATE OR REPLACE FUNCTION prevent_admin_audit_mutation()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'admin_audit_events is immutable and append-only';
      END;
      $$ LANGUAGE plpgsql;
    `)

    this.schema.raw(`
      CREATE TRIGGER trg_admin_audit_immutable
      BEFORE UPDATE OR DELETE ON admin_audit_events
      FOR EACH ROW
      EXECUTE FUNCTION prevent_admin_audit_mutation();
    `)
  }

  async down() {
    this.schema.raw('DROP TRIGGER IF EXISTS trg_admin_audit_immutable ON admin_audit_events')
    this.schema.raw('DROP FUNCTION IF EXISTS prevent_admin_audit_mutation()')
    this.schema.alterTable('admin_audit_events', (table) => {
      table.dropColumn('request_id')
      table.dropColumn('user_agent')
      table.dropColumn('actor_ip')
      table.dropColumn('after_state')
      table.dropColumn('before_state')
    })
  }
}
