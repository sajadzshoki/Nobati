import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Booking from '#models/booking'
import Business from '#models/business'
import Service from '#models/service'
import Employee from '#models/employee'
import BackgroundJob from '#models/background_job'
import BookingEvent from '#models/booking_event'
import Payment from '#models/payment'
import PaymentEvent from '#models/payment_event'
import bookingConfig from '#config/booking'
import { newId } from '#utils/id'
import { resourceKeyForEmployee } from '#services/availability/availability_engine'
import AvailabilityQueryService from '#services/availability/availability_query_service'
import { toBookingDto } from '#transformers/domain_transformers'
import AppException from '#exceptions/app_exception'

export type CreateBookingInput = {
  businessId: string
  serviceId: string
  employeeId?: string | null
  start: string
  end: string
  price?: number
  notes?: string
}

export default class BookingService {
  private availability = new AvailabilityQueryService()

  async listMine(userId: string, scope: 'upcoming' | 'past' = 'upcoming') {
    const now = DateTime.now()
    const rows = await Booking.query().where('customer_id', userId)
    const filtered = rows.filter((b) => {
      const upcoming = b.startAt >= now && (b.status === 'pending' || b.status === 'confirmed')
      return scope === 'upcoming' ? upcoming : !upcoming
    })
    filtered.sort((a, b) =>
      scope === 'upcoming'
        ? a.startAt.toMillis() - b.startAt.toMillis()
        : b.startAt.toMillis() - a.startAt.toMillis()
    )
    return filtered.map(toBookingDto)
  }

  async getById(userId: string, id: string) {
    const booking = await Booking.find(id)
    if (!booking || booking.customerId !== userId) return null
    return toBookingDto(booking)
  }

  async validateDraft(input: CreateBookingInput) {
    const result = await this.validateInternal(input)
    return {
      valid: result.errors.length === 0,
      errors: result.errors,
      warnings: result.warnings,
      serverPrice: result.serverPrice,
    }
  }

  async create(userId: string, input: CreateBookingInput) {
    const validation = await this.validateInternal(input)
    if (validation.errors.length) {
      const first = validation.errors[0]
      return {
        success: false as const,
        error: {
          code: this.mapError(first.code),
          message: first.message,
        },
      }
    }
    if (validation.warnings.some((w) => w.type === 'price_change')) {
      return {
        success: false as const,
        error: {
          code: 'PRICE_CHANGED' as const,
          message: 'قیمت این خدمت تغییر کرده است.',
          suggestedPrice: validation.serverPrice,
        },
      }
    }

    const business = validation.business!
    const service = validation.service!
    const employee = validation.employee
    const startAt = DateTime.fromISO(input.start, { setZone: true })
    const endAt = DateTime.fromISO(input.end, { setZone: true })
    const resourceKey = resourceKeyForEmployee(input.employeeId ?? null)
    const capacity =
      input.employeeId !== null && input.employeeId !== ''
        ? 1
        : Math.max(1, business.concurrentCapacity)

    try {
      const { booking, paymentRequired } = await db.transaction(async (trx) => {
        await trx.rawQuery('SELECT pg_advisory_xact_lock(hashtext(?))', [
          `${business.id}:${resourceKey}:${startAt.toFormat('yyyy-MM-dd')}`,
        ])

        const overlapping = await Booking.query({ client: trx })
          .where('business_id', business.id)
          .where('resource_key', resourceKey)
          .whereIn('status', [...bookingConfig.liveStatuses])
          .where('start_at', '<', endAt.toISO()!)
          .where('end_at', '>', startAt.toISO()!)
          .forUpdate()

        if (overlapping.length >= capacity) {
          throw AppException.conflict(
            'SLOT_UNAVAILABLE',
            'این ساعت با نوبت دیگری تداخل دارد. لطفاً زمان دیگری انتخاب کنید.',
            'timeSlot'
          )
        }

        const paymentMode =
          service.paymentMode === 'inherit' ? business.paymentMode : service.paymentMode
        const needsOnline = paymentMode === 'online_zarinpal'
        const holdExpires = needsOnline
          ? DateTime.now().plus({ minutes: bookingConfig.pendingHoldMinutes })
          : null

        const row = await Booking.create(
          {
            id: newId(),
            customerId: userId,
            businessId: business.id,
            serviceId: service.id,
            employeeId: input.employeeId ?? null,
            resourceKey,
            startAt,
            endAt,
            status: needsOnline ? 'pending' : 'confirmed',
            paymentStatus: needsOnline ? 'pending' : 'unpaid',
            priceToman: service.priceToman,
            serviceNameSnapshot: service.name,
            serviceDurationSnapshot: service.durationMinutes,
            employeeNameSnapshot: employee ? employee.displayName : null,
            notes: input.notes?.slice(0, bookingConfig.notesMaxLength) ?? null,
            holdExpiresAt: holdExpires,
          },
          { client: trx }
        )

        await BookingEvent.create(
          {
            id: newId(),
            bookingId: row.id,
            eventType: 'created',
            actorUserId: userId,
            payload: { paymentMode },
          },
          { client: trx }
        )

        if (holdExpires) {
          await BackgroundJob.create(
            {
              id: newId(),
              jobType: 'expire_booking_hold',
              payload: { bookingId: row.id },
              status: 'pending',
              attempts: 0,
              maxAttempts: 5,
              runAt: holdExpires,
              lastError: null,
            },
            { client: trx }
          )
        }

        return { booking: row, paymentRequired: needsOnline }
      })

      return { success: true as const, bookingId: booking.id, paymentRequired }
    } catch (error) {
      if (error instanceof AppException) {
        return {
          success: false as const,
          error: { code: error.code as 'SLOT_UNAVAILABLE', message: error.message },
        }
      }
      throw error
    }
  }

  async cancel(
    userId: string,
    bookingId: string,
    reason?: string
  ): Promise<
    | { success: true; message: string }
    | { success: false; error: { code: string; message: string } }
  > {
    const booking = await Booking.find(bookingId)
    if (!booking || booking.customerId !== userId) {
      return {
        success: false,
        error: { code: 'BOOKING_NOT_FOUND', message: 'این نوبت یافت نشد.' },
      }
    }
    if (booking.status === 'cancelled') {
      return {
        success: false,
        error: { code: 'ALREADY_CANCELLED', message: 'این نوبت قبلاً لغو شده است.' },
      }
    }
    if (!(bookingConfig.cancellableStatuses as readonly string[]).includes(booking.status)) {
      return {
        success: false,
        error: { code: 'PAST_BOOKING', message: 'این نوبت دیگر قابل لغو نیست.' },
      }
    }
    const minutesUntil = (booking.startAt.toMillis() - DateTime.now().toMillis()) / 60_000
    const businessForPolicy = await Business.find(booking.businessId)
    const window =
      businessForPolicy?.cancelMinMinutesBeforeStart ?? bookingConfig.cancelMinMinutesBeforeStart
    if (minutesUntil < window) {
      return {
        success: false,
        error: {
          code: 'POLICY_VIOLATION',
          message: `لغو نوبت فقط تا ${Math.round(window / 60)} ساعت پیش از شروع آن ممکن است.`,
        },
      }
    }

    booking.status = 'cancelled'
    booking.cancelledBy = 'customer'
    booking.cancellationReason = reason ?? null
    booking.holdExpiresAt = null

    // Paid bookings that the customer cancels within policy still need a
    // real gateway refund — mark payment `needs_refund` for ops; never claim
    // refunded here.
    if (booking.paymentStatus === 'paid') {
      booking.paymentStatus = 'needs_refund'
      const paid = await Payment.query()
        .where('booking_id', booking.id)
        .where('status', 'paid')
        .first()
      if (paid) {
        paid.status = 'needs_refund'
        paid.metadata = {
          ...((paid.metadata as object) ?? {}),
          reason: 'customer_cancelled',
          cancelledAt: DateTime.now().toISO(),
        }
        await paid.save()
        try {
          await PaymentEvent.create({
            id: newId(),
            paymentId: paid.id,
            eventType: 'needs_refund',
            idempotencyKey: `needs_refund:cancel:${paid.id}`,
            payload: { reason: 'customer_cancelled' },
          })
        } catch {
          // Concurrent cancel / already recorded.
        }
      }
    }

    await booking.save()
    await BookingEvent.create({
      id: newId(),
      bookingId: booking.id,
      eventType: 'cancelled',
      actorUserId: userId,
      payload: { reason: reason ?? null },
    })
    return { success: true, message: 'نوبت با موفقیت لغو شد.' }
  }

  async reschedule(userId: string, bookingId: string, newStart: string, newEnd: string) {
    const booking = await Booking.find(bookingId)
    if (!booking || booking.customerId !== userId) {
      return {
        success: false as const,
        error: { code: 'BOOKING_NOT_FOUND' as const, message: 'این نوبت یافت نشد.' },
      }
    }
    if (!(bookingConfig.reschedulableStatuses as readonly string[]).includes(booking.status)) {
      return {
        success: false as const,
        error: { code: 'NOT_RESCHEDULABLE' as const, message: 'این نوبت قابل جابه‌جایی نیست.' },
      }
    }
    const startAt = DateTime.fromISO(newStart, { setZone: true })
    const endAt = DateTime.fromISO(newEnd, { setZone: true })
    if (startAt < DateTime.now()) {
      return {
        success: false as const,
        error: { code: 'TIME_IN_PAST' as const, message: 'زمان انتخابی گذشته است.' },
      }
    }

    const businessTz = await Business.findOrFail(booking.businessId)
    const day = await this.availability.getDayAvailability({
      businessId: booking.businessId,
      date: startAt.setZone(businessTz.timezone).toFormat('yyyy-MM-dd'),
      serviceId: booking.serviceId,
      employeeId: booking.employeeId,
      excludeBookingId: booking.id,
    })
    const ok = day.slots.some((s) => s.start === startAt.toUTC().toISO())
    if (!ok) {
      return {
        success: false as const,
        error: {
          code: 'SLOT_UNAVAILABLE' as const,
          message: 'این ساعت دیگر رزروشدنی نیست.',
        },
      }
    }

    try {
      await db.transaction(async (trx) => {
        booking.useTransaction(trx)
        await trx.rawQuery('SELECT pg_advisory_xact_lock(hashtext(?))', [
          `${booking.businessId}:${booking.resourceKey}:${startAt.toFormat('yyyy-MM-dd')}`,
        ])
        const overlapping = await Booking.query({ client: trx })
          .where('business_id', booking.businessId)
          .where('resource_key', booking.resourceKey)
          .whereIn('status', [...bookingConfig.liveStatuses])
          .whereNot('id', booking.id)
          .where('start_at', '<', endAt.toISO()!)
          .where('end_at', '>', startAt.toISO()!)
          .forUpdate()
        const business = await Business.findOrFail(booking.businessId, { client: trx })
        const capacity = booking.employeeId ? 1 : Math.max(1, business.concurrentCapacity)
        if (overlapping.length >= capacity) {
          throw AppException.conflict('SLOT_UNAVAILABLE', 'این ساعت پر است.', 'timeSlot')
        }
        booking.startAt = startAt
        booking.endAt = endAt
        await booking.save()
        await BookingEvent.create(
          {
            id: newId(),
            bookingId: booking.id,
            eventType: 'rescheduled',
            actorUserId: userId,
            payload: { newStart, newEnd },
          },
          { client: trx }
        )
      })
    } catch (error) {
      if (error instanceof AppException) {
        return {
          success: false as const,
          error: { code: 'SLOT_UNAVAILABLE' as const, message: error.message },
        }
      }
      throw error
    }

    await booking.refresh()
    return { success: true as const, booking: toBookingDto(booking) }
  }

  /** Release expired unpaid holds — used by background worker. */
  async expireHold(bookingId: string) {
    const booking = await Booking.find(bookingId)
    if (!booking) return
    if (booking.status !== 'pending') return
    if (booking.paymentStatus === 'paid') return
    if (!booking.holdExpiresAt || booking.holdExpiresAt > DateTime.now()) return

    booking.status = 'cancelled'
    booking.paymentStatus = 'expired'
    booking.cancelledBy = 'system'
    booking.cancellationReason = 'hold_expired'
    booking.holdExpiresAt = null
    await booking.save()
    await BookingEvent.create({
      id: newId(),
      bookingId: booking.id,
      eventType: 'hold_expired',
      actorUserId: null,
      payload: {},
    })
  }

  private async validateInternal(input: CreateBookingInput) {
    const errors: Array<{ code: string; message: string; field?: string }> = []
    const warnings: Array<{ code: string; message: string; type: string }> = []

    const business = await Business.query()
      .where('id', input.businessId)
      .whereNull('deleted_at')
      .first()
    if (!business || business.status !== 'active') {
      errors.push({
        code: 'BUSINESS_NOT_AVAILABLE',
        message: 'این کسب‌وکار برای رزرو در دسترس نیست.',
        field: 'business',
      })
      return { errors, warnings, business: null, service: null, employee: null, serverPrice: 0 }
    }

    const service = await Service.query()
      .where('id', input.serviceId)
      .where('business_id', business.id)
      .whereNull('deleted_at')
      .first()
    if (!service) {
      errors.push({
        code: 'SERVICE_NOT_AVAILABLE',
        message: 'این خدمت در این کسب‌وکار پیدا نشد.',
        field: 'service',
      })
      return { errors, warnings, business, service: null, employee: null, serverPrice: 0 }
    }
    if (service.status !== 'active') {
      errors.push({
        code: 'SERVICE_NOT_AVAILABLE',
        message: 'این خدمت فعلاً قابل رزرو نیست.',
        field: 'service',
      })
    }

    let employee: Employee | null = null
    if (input.employeeId) {
      employee = await Employee.query()
        .where('id', input.employeeId)
        .where('business_id', business.id)
        .whereNull('deleted_at')
        .first()
      if (!employee) {
        errors.push({
          code: 'EMPLOYEE_NOT_AVAILABLE',
          message: 'این پرسنل دیگر در این کسب‌وکار نیست.',
          field: 'employee',
        })
      } else if (employee.status !== 'active') {
        errors.push({
          code: 'EMPLOYEE_NOT_AVAILABLE',
          message: 'این پرسنل فعلاً پذیرش ندارد.',
          field: 'employee',
        })
      }
    }

    if (input.price !== undefined && input.price !== service.priceToman) {
      warnings.push({
        type: 'price_change',
        code: 'PRICE_CHANGED',
        message: 'قیمت این خدمت تغییر کرده است.',
      })
    }

    const startAt = DateTime.fromISO(input.start, { setZone: true })
    const endAt = DateTime.fromISO(input.end, { setZone: true })
    const minutes = endAt.diff(startAt, 'minutes').minutes
    if (!Number.isFinite(minutes) || Math.abs(minutes - service.durationMinutes) > 5) {
      errors.push({
        code: 'DURATION_MISMATCH',
        message: 'مدت زمان نوبت با مدت خدمت همخوانی ندارد.',
        field: 'timeSlot',
      })
    }

    const dateKey = startAt.setZone(business.timezone).toFormat('yyyy-MM-dd')
    const day = await this.availability.getDayAvailability({
      businessId: business.id,
      date: dateKey,
      serviceId: service.id,
      employeeId: input.employeeId ?? null,
    })
    const slotOk = day.slots.some((s) => s.start === startAt.toUTC().toISO())
    if (!slotOk) {
      errors.push({
        code: 'SLOT_UNAVAILABLE',
        message: 'این ساعت دیگر رزروشدنی نیست. لطفاً زمان دیگری انتخاب کنید.',
        field: 'timeSlot',
      })
    }

    return {
      errors,
      warnings,
      business,
      service,
      employee,
      serverPrice: service.priceToman,
    }
  }

  private mapError(code: string) {
    if (code === 'SLOT_UNAVAILABLE' || code === 'PRICE_CHANGED') return code
    return 'VALIDATION_ERROR'
  }
}
