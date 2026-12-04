import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import vine from '@vinejs/vine'
import Booking from '#models/booking'
import Payment from '#models/payment'

const exportQueryValidator = vine.compile(
  vine.object({
    dataset: vine.enum(['bookings', 'payments'] as const).optional(),
    limit: vine.number().min(1).max(5000).optional(),
  })
)

/**
 * Neutralize Excel/Sheets CSV formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`)
 * by prefixing a leading single quote before standard CSV quoting.
 */
export function escapeCsvCell(raw: unknown): string {
  const str = raw === null || raw === undefined ? '' : String(raw)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`
  }
  return neutralized
}

export function rowsToCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map((h) => escapeCsvCell(h)).join(',')]
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','))
  }
  // UTF-8 BOM so Persian text opens cleanly in Excel
  return `\uFEFF${lines.join('\r\n')}`
}

export default class AdminReportsController {
  async summary({ response }: HttpContext) {
    const [
      usersCount,
      businessesCount,
      bookingsCount,
      confirmedCount,
      cancelledCount,
      paidSumRow,
      discountsRedeemedRow,
      activeCampaignsRow,
      openTicketsRow,
    ] = await Promise.all([
      db.from('users').whereNull('deleted_at').count('* as c').first(),
      db
        .from('businesses')
        .whereNull('deleted_at')
        .where('status', 'active')
        .count('* as c')
        .first(),
      db.from('bookings').count('* as c').first(),
      db.from('bookings').where('status', 'confirmed').count('* as c').first(),
      db.from('bookings').where('status', 'cancelled').count('* as c').first(),
      db.from('payments').where('status', 'paid').sum('amount_toman as total').first(),
      db.from('discount_codes').sum('used_count as total').first(),
      db.from('campaigns').where('status', 'active').count('* as c').first(),
      db.from('support_tickets').where('status', 'open').count('* as c').first(),
    ])

    return response.ok({
      usersCount: Number(usersCount?.c ?? 0),
      activeBusinessesCount: Number(businessesCount?.c ?? 0),
      totalBookingsCount: Number(bookingsCount?.c ?? 0),
      confirmedBookingsCount: Number(confirmedCount?.c ?? 0),
      cancelledBookingsCount: Number(cancelledCount?.c ?? 0),
      verifiedRevenueToman: Number(paidSumRow?.total ?? 0),
      discountsRedeemedCount: Number(discountsRedeemedRow?.total ?? 0),
      activeCampaignsCount: Number(activeCampaignsRow?.c ?? 0),
      openSupportTicketsCount: Number(openTicketsRow?.c ?? 0),
      generatedAt: new Date().toISOString(),
    })
  }

  async export({ request, response }: HttpContext) {
    const { dataset = 'bookings', limit = 1000 } = await request.validateUsing(exportQueryValidator)

    if (dataset === 'payments') {
      const payments = await Payment.query().orderBy('created_at', 'desc').limit(limit)
      const csv = rowsToCsv(
        ['id', 'bookingId', 'userId', 'amountToman', 'amountRial', 'status', 'refId', 'createdAt'],
        payments.map((p) => [
          p.id,
          p.bookingId,
          p.userId,
          p.amountToman,
          p.amountRial,
          p.status,
          p.refId ?? '',
          p.createdAt.toISO() ?? '',
        ])
      )
      response.header('Content-Type', 'text/csv; charset=utf-8')
      response.header('Content-Disposition', 'attachment; filename="nobati-payments.csv"')
      return response.send(csv)
    }

    const bookings = await Booking.query().orderBy('created_at', 'desc').limit(limit)
    const csv = rowsToCsv(
      [
        'id',
        'businessId',
        'customerId',
        'serviceName',
        'priceToman',
        'status',
        'paymentStatus',
        'startAt',
        'endAt',
        'notes',
        'createdAt',
      ],
      bookings.map((b) => [
        b.id,
        b.businessId,
        b.customerId,
        b.serviceNameSnapshot,
        b.priceToman,
        b.status,
        b.paymentStatus,
        b.startAt.toISO() ?? '',
        b.endAt.toISO() ?? '',
        b.notes ?? '',
        b.createdAt.toISO() ?? '',
      ])
    )
    response.header('Content-Type', 'text/csv; charset=utf-8')
    response.header('Content-Disposition', 'attachment; filename="nobati-bookings.csv"')
    return response.send(csv)
  }
}
