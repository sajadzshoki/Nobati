import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import User from '#models/user'
import type { CampaignRuleSpec } from '#models/campaign'

export default class SegmentationService {
  buildQuery(spec: CampaignRuleSpec, client?: TransactionClientContract) {
    const q = User.query(client ? { client } : undefined)
      .whereNull('deleted_at')
      .where('status', 'active')

    if (spec.minRegistrationSeq !== undefined) {
      q.where('registration_seq', '>=', spec.minRegistrationSeq)
    }
    if (spec.maxRegistrationSeq !== undefined) {
      q.where('registration_seq', '<=', spec.maxRegistrationSeq)
    }
    if (spec.registeredFrom) {
      const dt = DateTime.fromISO(spec.registeredFrom, { zone: 'Asia/Tehran' })
      if (dt.isValid) q.where('created_at', '>=', dt.startOf('day').toUTC().toISO()!)
    }
    if (spec.registeredTo) {
      const dt = DateTime.fromISO(spec.registeredTo, { zone: 'Asia/Tehran' })
      if (dt.isValid) q.where('created_at', '<=', dt.endOf('day').toUTC().toISO()!)
    }
    if (spec.marketingOptInOnly) {
      q.where('marketing_opt_in', true)
    }
    if (spec.bookingStatus === 'never_booked') {
      q.whereNotExists(
        db.from('bookings').whereColumn('bookings.customer_id', 'users.id').select('bookings.id')
      )
    } else if (spec.bookingStatus === 'has_completed') {
      q.whereExists(
        db
          .from('bookings')
          .whereColumn('bookings.customer_id', 'users.id')
          .where('bookings.status', 'completed')
          .select('bookings.id')
      )
    }
    if (spec.minCompletedBookings !== undefined && spec.minCompletedBookings > 0) {
      q.whereRaw(
        "(SELECT COUNT(*) FROM bookings WHERE bookings.customer_id = users.id AND bookings.status = 'completed') >= ?",
        [spec.minCompletedBookings]
      )
    }
    if (spec.inactiveDays !== undefined && spec.inactiveDays > 0) {
      const cutoff = DateTime.now().minus({ days: spec.inactiveDays }).toUTC().toISO()!
      q.where((sub) => {
        sub.whereNull('last_login_at').orWhere('last_login_at', '<', cutoff)
      })
    }

    return q.orderBy('registration_seq', 'asc')
  }

  async preview(spec: CampaignRuleSpec, sampleLimit = 10) {
    const countRows = await this.buildQuery(spec).clone().count('* as total')
    const totalMatched = Number(countRows[0]?.$extras.total ?? countRows[0]?.$extras.count ?? 0)
    const sample = await this.buildQuery(spec).limit(sampleLimit)

    return {
      totalMatched,
      sampleUsers: sample.map((u) => ({
        id: u.id,
        registrationSeq: u.registrationSeq,
        phone: u.phone,
        fullName: [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.phone,
        marketingOptIn: Boolean(u.marketingOptIn),
        createdAt: u.createdAt.toISO(),
      })),
    }
  }

  async matchingUserIds(
    spec: CampaignRuleSpec,
    trx?: TransactionClientContract
  ): Promise<string[]> {
    const rows = await this.buildQuery(spec, trx).select('id')
    return rows.map((r) => r.id)
  }
}
