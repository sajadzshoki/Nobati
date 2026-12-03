import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { DateTime } from 'luxon'
import BackgroundJob from '#models/background_job'
import BookingService from '#services/bookings/booking_service'

export default class ProcessJobs extends BaseCommand {
  static commandName = 'jobs:process'
  static description = 'Process due background jobs (hold expiry, retries)'

  static options: CommandOptions = {
    startApp: true,
  }

  async run() {
    const due = await BackgroundJob.query()
      .where('status', 'pending')
      .where('run_at', '<=', DateTime.now().toISO()!)
      .limit(50)

    const bookings = new BookingService()
    for (const job of due) {
      job.status = 'processing'
      job.attempts += 1
      await job.save()
      try {
        if (job.jobType === 'expire_booking_hold') {
          await bookings.expireHold(String((job.payload as { bookingId?: string }).bookingId))
        }
        job.status = 'done'
        job.lastError = null
        await job.save()
      } catch (error) {
        job.status = job.attempts >= job.maxAttempts ? 'failed' : 'pending'
        job.lastError = error instanceof Error ? error.message : String(error)
        job.runAt = DateTime.now().plus({ minutes: 2 })
        await job.save()
      }
    }

    this.logger.info(`processed ${due.length} jobs`)
  }
}
