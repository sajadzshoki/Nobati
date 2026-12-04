import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import db from '@adonisjs/lucid/services/db'
import { DateTime } from 'luxon'
import BackgroundJob from '#models/background_job'
import BookingService from '#services/bookings/booking_service'

export default class ProcessJobs extends BaseCommand {
  static commandName = 'jobs:process'
  static description = 'Process due background jobs (hold expiry, retries)'

  static options: CommandOptions = {
    startApp: true,
  }

  @flags.boolean({ description: 'Run continuously every 60 seconds as a worker loop' })
  declare watch: boolean

  @flags.number({ description: 'Poll interval in seconds when --watch is enabled (default 60)' })
  declare interval: number

  async processOnce(): Promise<number> {
    const claimedJobs = await db.transaction(async (trx) => {
      const due = await BackgroundJob.query({ client: trx })
        .where('status', 'pending')
        .where('run_at', '<=', DateTime.now().toSQL()!)
        .orderBy('run_at', 'asc')
        .limit(50)
        .forUpdate()
        .skipLocked()

      for (const job of due) {
        job.status = 'processing'
        job.attempts += 1
        await job.save()
      }
      return due
    })

    const bookings = new BookingService()
    for (const job of claimedJobs) {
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

    return claimedJobs.length
  }

  async run() {
    if (!this.watch) {
      const count = await this.processOnce()
      this.logger.info(`processed ${count} jobs`)
      return
    }

    const pollMs = Math.max(5, Number(this.interval) || 60) * 1000
    let stopping = false
    const onSignal = () => {
      stopping = true
    }
    process.on('SIGINT', onSignal)
    process.on('SIGTERM', onSignal)

    this.logger.info(`starting jobs:process worker loop (interval=${pollMs / 1000}s)`)
    while (!stopping) {
      try {
        const count = await this.processOnce()
        if (count > 0) {
          this.logger.info(`processed ${count} jobs`)
        }
      } catch (error) {
        this.logger.error(error instanceof Error ? error.message : String(error))
      }

      if (stopping) break
      await new Promise((resolve) => setTimeout(resolve, pollMs))
    }

    process.off('SIGINT', onSignal)
    process.off('SIGTERM', onSignal)
    this.logger.info('jobs:process worker stopped gracefully')
  }
}
