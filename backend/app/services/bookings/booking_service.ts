import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Booking from '#models/booking'
import Business from '#models/business'
import BusinessCategory from '#models/business_category'
import Service from '#models/service'
import Employee from '#models/employee'
import BackgroundJob from '#models/background_job'
import BookingEvent from '#models/booking_event'
import Payment from '#models/payment'
import PaymentEvent from '#models/payment_event'
import bookingConfig from '#config/booking'
import availabilityConfig from '#config/availability'
import { newId } from '#utils/id'
import { resourceKeyForEmployee } from '#services/availability/availability_engine'
import AvailabilityQueryService from '#services/availability/availability_query_service'
import { toBookingDto } from '#transformers/domain_transformers'
import AppException from '#exceptions/app_exception'
import ActivityService from '#services/analytics/activity_service'
import DiscountService from '#services/campaigns/discount_service'

export type CreateBookingInput = {
  businessId: string
  serviceId: string
  employeeId?: string | null
  start: string
  end: string
  price?: number
  notes?: string
  discountCode?: string
}

export default class BookingService {
  private availability = new AvailabilityQueryService()

  async listMine(
    userId: string,
    scope: 'upcoming' | 'past' = 'upcoming',
    options: { page?: number; perPage?: number } = {}
  ) {
    const nowIso = DateTime.now().toUTC().toISO()!
    const page = Math.max(1, Number(options.page) || 1)
    const perPage = Math.min(100, Math.max(1, Number(options.perPage) || 50))

    const q = Booking.query().where('customer_id', userId)
    if (scope === 'upcoming') {
      q.where('start_at', '>=', nowIso)
        .whereIn('status', ['pending', 'confirmed'])
        .orderBy('start_at', 'asc')
    } else {
      q.where((builder) => {
        builder.where('start_at', '<', nowIso).orWhereNotIn('status', ['pending', 'confirmed'])
      }).orderBy('start_at', 'desc')
    }

    const paginated = await q.paginate(page, perPage)
    const rows = paginated.all()
    const items = await this.enrichBookings(rows)
    return {
      items,
      total: paginated.total,
      page: paginated.currentPage,
      perPage: paginated.perPage,
    }
  }

  async getById(userId: string, id: string) {
    const booking = await Booking.find(id)
    if (!booking || booking.customerId !== userId) return null
    const [dto] = await this.enrichBookings([booking])
    return dto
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
        // Lock `businesses` row first for consistent cross-service lock ordering.
        await Business.query({ client: trx }).where('id', business.id).forUpdate().firstOrFail()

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

        let finalPriceToman = service.priceToman
        let discountId: string | null = null
        let discountAmountToman = 0
        let originalPriceToman: number | null = null
        let appliedDiscount: Awaited<ReturnType<DiscountService['validateForOrder']>> | null = null

        if (input.discountCode?.trim()) {
          const discSvc = new DiscountService()
          appliedDiscount = await discSvc.validateForOrder(
            userId,
            input.discountCode,
            {
              amountToman: service.priceToman,
              categoryId: business.categoryId,
              businessId: business.id,
              serviceId: service.id,
            },
            trx
          )
          originalPriceToman = service.priceToman
          discountId = appliedDiscount.discount.id
          discountAmountToman = appliedDiscount.discountAmountToman
          finalPriceToman = appliedDiscount.finalAmountToman
        }

        const actuallyNeedsOnline = needsOnline && finalPriceToman > 0
        const holdExpires = actuallyNeedsOnline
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
            status: actuallyNeedsOnline ? 'pending' : 'confirmed',
            paymentStatus: actuallyNeedsOnline
              ? 'pending'
              : needsOnline && discountAmountToman > 0
                ? 'paid'
                : 'unpaid',
            priceToman: finalPriceToman,
            discountId,
            discountAmountToman,
            originalPriceToman,
            serviceNameSnapshot: service.name,
            serviceDurationSnapshot: service.durationMinutes,
            employeeNameSnapshot: employee ? employee.displayName : null,
            notes: input.notes?.slice(0, bookingConfig.notesMaxLength) ?? null,
            holdExpiresAt: holdExpires,
          },
          { client: trx }
        )

        if (appliedDiscount) {
          await new DiscountService().redeemInTransaction(
            trx,
            appliedDiscount.discount,
            userId,
            row.id,
            discountAmountToman
          )
        }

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

        return { booking: row, paymentRequired: actuallyNeedsOnline }
      })

      await ActivityService.recordSafe({
        userId,
        eventType: 'booking.created',
        entityType: 'booking',
        entityId: booking.id,
        metadata: {
          businessId: booking.businessId,
          serviceId: booking.serviceId,
          employeeId: booking.employeeId,
          paymentRequired,
        },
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
    const precheck = await Booking.find(bookingId)
    if (!precheck || precheck.customerId !== userId) {
      return {
        success: false,
        error: { code: 'BOOKING_NOT_FOUND', message: 'این نوبت یافت نشد.' },
      }
    }

    return db.transaction(async (trx) => {
      const businessForPolicy = await Business.query({ client: trx })
        .where('id', precheck.businessId)
        .forUpdate()
        .first()
      const booking = await Booking.query({ client: trx })
        .where('id', bookingId)
        .forUpdate()
        .first()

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

      if (booking.paymentStatus === 'paid') {
        booking.paymentStatus = 'needs_refund'
        const paid = await Payment.query({ client: trx })
          .where('booking_id', booking.id)
          .where('status', 'paid')
          .forUpdate()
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
            await PaymentEvent.create(
              {
                id: newId(),
                paymentId: paid.id,
                eventType: 'needs_refund',
                idempotencyKey: `needs_refund:cancel:${paid.id}`,
                payload: { reason: 'customer_cancelled' },
              },
              { client: trx }
            )
          } catch {
            // Concurrent cancel / already recorded.
          }
        }
      } else if (booking.paymentStatus === 'pending') {
        booking.paymentStatus = 'unpaid'
        await Payment.query({ client: trx })
          .where('booking_id', booking.id)
          .whereIn('status', ['initiated', 'redirecting'])
          .update({ status: 'cancelled' })
      }

      await booking.save()
      await BookingEvent.create(
        {
          id: newId(),
          bookingId: booking.id,
          eventType: 'cancelled',
          actorUserId: userId,
          payload: { reason: reason ?? null },
        },
        { client: trx }
      )
      await ActivityService.recordSafe(
        {
          userId,
          eventType: 'booking.cancelled',
          entityType: 'booking',
          entityId: booking.id,
          metadata: { by: 'customer', businessId: booking.businessId },
        },
        trx
      )
      return { success: true, message: 'نوبت با موفقیت لغو شد.' }
    })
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
    if (booking.status === 'pending' && booking.paymentStatus === 'pending') {
      return {
        success: false as const,
        error: {
          code: 'NOT_RESCHEDULABLE' as const,
          message:
            'نوبت در انتظار پرداخت قابل جابه‌جایی نیست؛ ابتدا پرداخت را تکمیل یا نوبت را لغو کنید.',
        },
      }
    }

    const startAt = DateTime.fromISO(newStart, { setZone: true })
    const endAt = DateTime.fromISO(newEnd, { setZone: true })
    if (!startAt.isValid || !endAt.isValid) {
      return {
        success: false as const,
        error: { code: 'SLOT_UNAVAILABLE' as const, message: 'بازهٔ زمانی نامعتبر است.' },
      }
    }
    if (startAt < DateTime.now()) {
      return {
        success: false as const,
        error: { code: 'TIME_IN_PAST' as const, message: 'زمان انتخابی گذشته است.' },
      }
    }

    const businessTz = await Business.findOrFail(booking.businessId)
    const targetDate = startAt.setZone(businessTz.timezone).toFormat('yyyy-MM-dd')
    const horizonKey = DateTime.now()
      .setZone(businessTz.timezone)
      .plus({ days: availabilityConfig.horizonDays })
      .toFormat('yyyy-MM-dd')
    if (targetDate > horizonKey) {
      return {
        success: false as const,
        error: {
          code: 'SLOT_UNAVAILABLE' as const,
          message: `جابه‌جایی فقط تا ${availabilityConfig.horizonDays} روز آینده امکان‌پذیر است.`,
        },
      }
    }

    const day = await this.availability.getDayAvailability({
      businessId: booking.businessId,
      date: targetDate,
      serviceId: booking.serviceId,
      employeeId: booking.employeeId,
      excludeBookingId: booking.id,
    })
    const ok = day.slots.some(
      (s) => s.start === startAt.toUTC().toISO() && s.end === endAt.toUTC().toISO()
    )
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
        const business = await Business.query({ client: trx })
          .where('id', booking.businessId)
          .forUpdate()
          .firstOrFail()

        const lockedBooking = await Booking.query({ client: trx })
          .where('id', booking.id)
          .forUpdate()
          .firstOrFail()

        if (
          !(bookingConfig.reschedulableStatuses as readonly string[]).includes(lockedBooking.status)
        ) {
          throw AppException.conflict('NOT_RESCHEDULABLE', 'این نوبت قابل جابه‌جایی نیست.')
        }

        await trx.rawQuery('SELECT pg_advisory_xact_lock(hashtext(?))', [
          `${lockedBooking.businessId}:${lockedBooking.resourceKey}:${startAt.toFormat('yyyy-MM-dd')}`,
        ])
        const overlapping = await Booking.query({ client: trx })
          .where('business_id', lockedBooking.businessId)
          .where('resource_key', lockedBooking.resourceKey)
          .whereIn('status', [...bookingConfig.liveStatuses])
          .whereNot('id', lockedBooking.id)
          .where('start_at', '<', endAt.toISO()!)
          .where('end_at', '>', startAt.toISO()!)
          .forUpdate()
        const capacity = lockedBooking.employeeId ? 1 : Math.max(1, business.concurrentCapacity)
        if (overlapping.length >= capacity) {
          throw AppException.conflict('SLOT_UNAVAILABLE', 'این ساعت پر است.', 'timeSlot')
        }
        lockedBooking.startAt = startAt
        lockedBooking.endAt = endAt
        await lockedBooking.save()
        await BookingEvent.create(
          {
            id: newId(),
            bookingId: lockedBooking.id,
            eventType: 'rescheduled',
            actorUserId: userId,
            payload: { newStart, newEnd },
          },
          { client: trx }
        )
        await ActivityService.recordSafe(
          {
            userId,
            eventType: 'booking.rescheduled',
            entityType: 'booking',
            entityId: lockedBooking.id,
            metadata: { businessId: lockedBooking.businessId },
          },
          trx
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
    const [dto] = await this.enrichBookings([booking])
    return { success: true as const, booking: dto }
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

  private async enrichBookings(rows: Booking[]) {
    if (rows.length === 0) return []
    const businessIds = [...new Set(rows.map((b) => b.businessId))]
    const businesses = await Business.query().whereIn('id', businessIds)
    const bizMap = new Map(businesses.map((b) => [b.id, b]))
    const categoryIds = [...new Set(businesses.map((b) => b.categoryId))]
    const categories =
      categoryIds.length > 0 ? await BusinessCategory.query().whereIn('id', categoryIds) : []
    const catMap = new Map(categories.map((c) => [c.id, c]))

    return rows.map((b) => {
      const biz = bizMap.get(b.businessId)
      const cat = biz ? catMap.get(biz.categoryId) : undefined
      return toBookingDto(b, {
        businessName: biz?.name ?? null,
        categoryName: cat?.name ?? null,
        cancelMinMinutesBeforeStart:
          biz?.cancelMinMinutesBeforeStart ?? bookingConfig.cancelMinMinutesBeforeStart,
      })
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
      } else {
        const assignment = await db
          .from('employee_services')
          .where('business_id', business.id)
          .where('employee_id', employee.id)
          .where('service_id', service.id)
          .first()
        if (!assignment) {
          errors.push({
            code: 'EMPLOYEE_NOT_AVAILABLE',
            message: 'این پرسنل این خدمت را ارائه نمی‌دهد.',
            field: 'employee',
          })
        }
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
    if (!startAt.isValid || !endAt.isValid) {
      errors.push({
        code: 'SLOT_UNAVAILABLE',
        message: 'بازهٔ زمانی انتخابی نامعتبر است.',
        field: 'timeSlot',
      })
      return {
        errors,
        warnings,
        business,
        service,
        employee,
        serverPrice: service.priceToman,
      }
    }

    const minutes = Math.round(endAt.diff(startAt, 'minutes').minutes)
    if (!Number.isFinite(minutes) || minutes !== service.durationMinutes) {
      errors.push({
        code: 'DURATION_MISMATCH',
        message: 'مدت زمان نوبت با مدت خدمت همخوانی ندارد.',
        field: 'timeSlot',
      })
    }

    const timezone = business.timezone || availabilityConfig.defaultTimezone
    const dateKey = startAt.setZone(timezone).toFormat('yyyy-MM-dd')
    const horizonKey = DateTime.now()
      .setZone(timezone)
      .plus({ days: availabilityConfig.horizonDays })
      .toFormat('yyyy-MM-dd')
    if (dateKey > horizonKey) {
      errors.push({
        code: 'SLOT_UNAVAILABLE',
        message: `رزرو فقط تا ${availabilityConfig.horizonDays} روز آینده امکان‌پذیر است.`,
        field: 'timeSlot',
      })
      return {
        errors,
        warnings,
        business,
        service,
        employee,
        serverPrice: service.priceToman,
      }
    }

    const day = await this.availability.getDayAvailability({
      businessId: business.id,
      date: dateKey,
      serviceId: service.id,
      employeeId: input.employeeId ?? null,
    })
    const slotOk = day.slots.some(
      (s) => s.start === startAt.toUTC().toISO() && s.end === endAt.toUTC().toISO()
    )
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
