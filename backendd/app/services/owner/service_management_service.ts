import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Service from '#models/service'
import Booking from '#models/booking'
import bookingConfig from '#config/booking'
import AppException from '#exceptions/app_exception'
import { newId } from '#utils/id'
import { validateServiceInput, type ServiceInputLike } from '#utils/validation'
import { toBookableServiceDto } from '#transformers/domain_transformers'
import { assertOwnedBusiness } from '#services/owner/owner_access'

type ServiceStatus = 'active' | 'inactive'
type DeletePolicy = { canDelete: boolean; blocker: 'has_live_bookings' | null; hint: string | null }

export default class ServiceManagementService {
  async list(userId: string, businessId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const services = await Service.query()
      .where('business_id', business.id)
      .whereNull('deleted_at')
      .orderBy('name', 'asc')
    const byService = await this.employeeIdsByService(business.id)
    return Promise.all(services.map((s) => this.view(s, byService.get(s.id) ?? [])))
  }

  async get(userId: string, businessId: string, serviceId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const service = await this.findService(business.id, serviceId)
    const byService = await this.employeeIdsByService(business.id)
    return this.view(service, byService.get(service.id) ?? [])
  }

  async create(userId: string, businessId: string, input: ServiceInputLike) {
    const business = await assertOwnedBusiness(userId, businessId)
    const fields = this.toFields(input)
    const service = await Service.create({
      id: newId(),
      businessId: business.id,
      ...fields,
      paymentMode: 'inherit',
      deletedAt: null,
    })
    return this.view(service, [])
  }

  async update(userId: string, businessId: string, serviceId: string, input: ServiceInputLike) {
    const business = await assertOwnedBusiness(userId, businessId)
    const service = await this.findService(business.id, serviceId)
    const fields = this.toFields(input)
    service.merge(fields)
    await service.save()
    const byService = await this.employeeIdsByService(business.id)
    return this.view(service, byService.get(service.id) ?? [])
  }

  async setStatus(userId: string, businessId: string, serviceId: string, status: ServiceStatus) {
    const business = await assertOwnedBusiness(userId, businessId)
    const service = await this.findService(business.id, serviceId)
    if (status !== 'active' && status !== 'inactive') {
      throw AppException.validation('وضعیت سرویس نامعتبر است.', 'status')
    }
    if (service.status !== status) {
      service.status = status
      await service.save()
    }
    const byService = await this.employeeIdsByService(business.id)
    return this.view(service, byService.get(service.id) ?? [])
  }

  async remove(userId: string, businessId: string, serviceId: string) {
    const business = await assertOwnedBusiness(userId, businessId)
    const service = await this.findService(business.id, serviceId)
    const counts = await this.counts(business.id, serviceId)
    const policy = this.deletePolicy(counts)
    if (!policy.canDelete) {
      throw AppException.conflict('CONFLICT', policy.hint ?? 'این سرویس فعلاً قابل حذف نیست.')
    }
    service.deletedAt = DateTime.now()
    await service.save()
  }

  /* ─────────────────────────── internals ─────────────────────────── */

  private async findService(businessId: string, serviceId: string): Promise<Service> {
    const service = await Service.query()
      .where('id', serviceId)
      .where('business_id', businessId)
      .whereNull('deleted_at')
      .first()
    if (!service) {
      // Belongs to another business, or never existed — same Not Found either
      // way, so a service id never leaks another owner's existence.
      throw AppException.notFound('چنین سرویسی در این کسب‌وکار ثبت نشده است.')
    }
    return service
  }

  private toFields(input: ServiceInputLike) {
    const error = validateServiceInput(input)
    if (error) throw AppException.validation(error.message, error.field)
    return {
      name: input.name.trim(),
      description: input.description?.trim() || null,
      priceToman: input.price,
      durationMinutes: input.durationMinutes,
      status: input.status,
    }
  }

  private async counts(businessId: string, serviceId: string) {
    const allRow = await Booking.query()
      .where('business_id', businessId)
      .where('service_id', serviceId)
      .count('* as total')
    const liveRow = await Booking.query()
      .where('business_id', businessId)
      .where('service_id', serviceId)
      .whereIn('status', [...bookingConfig.liveStatuses])
      .where('end_at', '>', DateTime.now().toUTC().toISO()!)
      .count('* as total')
    return {
      all: Number(allRow[0].$extras.total ?? 0),
      live: Number(liveRow[0].$extras.total ?? 0),
    }
  }

  private deletePolicy(counts: { all: number; live: number }): DeletePolicy {
    if (counts.live > 0) {
      return {
        canDelete: false,
        blocker: 'has_live_bookings',
        hint: `این سرویس ${counts.live} نوبت پیش‌رو دارد و حذف نمی‌شود. تا تکلیف آن نوبت‌ها روشن شود، «غیرفعال‌کردن» همان کاری را می‌کند که می‌خواهید.`,
      }
    }
    if (counts.all > 0) {
      return {
        canDelete: true,
        blocker: null,
        hint: `${counts.all} نوبتِ گذشته به این سرویس اشاره می‌کند؛ آن رکوردها در تاریخچه با نام و مدت همین سرویس می‌مانند.`,
      }
    }
    return { canDelete: true, blocker: null, hint: null }
  }

  private async employeeIdsByService(businessId: string) {
    const links = await db.from('employee_services').where('business_id', businessId)
    const byService = new Map<string, string[]>()
    for (const link of links) {
      const list = byService.get(link.service_id) ?? []
      list.push(link.employee_id)
      byService.set(link.service_id, list)
    }
    return byService
  }

  private async view(service: Service, employeeIds: string[]) {
    const counts = await this.counts(service.businessId, service.id)
    return {
      ...toBookableServiceDto(service, employeeIds),
      liveBookingCount: counts.live,
      bookingCount: counts.all,
      deletePolicy: this.deletePolicy(counts),
    }
  }
}
