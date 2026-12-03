import fs from 'node:fs'

const all = fs.readFileSync('app/controllers/api_controllers.ts', 'utf8')
const histStart = all.indexOf('export class HistoryController')
const bookingStart = all.indexOf('const bookingValidator')
const payStart = all.indexOf('export class PaymentsController')

fs.writeFileSync(
  'app/controllers/businesses_controller.ts',
  `${all.slice(0, histStart).trim()}\n`
)

const hist = `import type { HttpContext } from '@adonisjs/core/http'
import BusinessDiscoveryService from '#services/businesses/business_discovery_service'

${all
  .slice(histStart, bookingStart)
  .replace('export class HistoryController', 'export default class HistoryController')
  .trim()}
`
fs.writeFileSync('app/controllers/history_controller.ts', `${hist.trim()}\n`)

const bookings = `import type { HttpContext } from '@adonisjs/core/http'
import BookingService from '#services/bookings/booking_service'
import vine from '@vinejs/vine'

${all
  .slice(bookingStart, payStart)
  .replace('export class BookingsController', 'export default class BookingsController')
  .trim()}
`
fs.writeFileSync('app/controllers/bookings_controller.ts', `${bookings.trim()}\n`)

const payments = `import type { HttpContext } from '@adonisjs/core/http'
import PaymentService from '#services/payments/payment_service'

${all
  .slice(payStart)
  .replace('export class PaymentsController', 'export default class PaymentsController')
  .trim()}
`
fs.writeFileSync('app/controllers/payments_controller.ts', `${payments.trim()}\n`)

fs.unlinkSync('app/controllers/api_controllers.ts')
console.log('split ok')
