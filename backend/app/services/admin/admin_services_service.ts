import Service, { type ServicePaymentMode, type ServiceStatus } from '#models/service'
import Business from '#models/business'
import EmployeeService from '#models/employee_service'
import AppException from '#exceptions/app_exception'
import { paginateQuery, type PaginationInput } from '#utils/pagination'
import AuditLogger, { type AuditRequestContext } from '#services/admin/audit_logger'

export interface AdminServiceListFilter extends PaginationInput {
  q?: string
  businessId?: string
  status?: ServiceStatus
  paymentMode?: ServicePaymentMode
}

export interface AdminUpdateServiceInput {
  name?: string
  description?: string | null
  durationMinutes?: number
  price?: number
  status?: ServiceStatus
  paymentMode?: ServicePaymentMode
}

export default class AdminServicesService {
  async list(filter: AdminServiceListFilter = {}) {
    const q = Service.query().whereNull('deleted_at')
    if (filter.businessId) q.where('business_id', filter.businessId)
    if (filter.status) q.where('status', filter.status)
    if (filter.paymentMode) q.where('payment_mode', filter.paymentMode)
    if (filter.q?.trim()) {
      const needle = `%${filter.q.trim()}%`
      q.where((sub) => {
        sub.whereILike('name', needle).orWhereILike('description', needle)
      })
    }
    q.orderBy('created_at', 'desc')

    const result = await paginateQuery(q, filter)
    const bizIds = [...new Set(result.items.map((s) => s.businessId))]
    const svcIds = result.items.map((s) => s.id)
    const [businesses, empLinks] = await Promise.all([
      bizIds.length ? Business.query().whereIn('id', bizIds) : [],
      svcIds.length ? EmployeeService.query().whereIn('service_id', svcIds) : [],
    ])
    const bizMap = new Map(businesses.map((b) => [b.id, b.name]))
    const empCountMap = new Map<string, number>()
    for (const l of empLinks) {
      empCountMap.set(l.serviceId, (empCountMap.get(l.serviceId) ?? 0) + 1)
    }

    return {
      items: result.items.map((s) => ({
        id: s.id,
        businessId: s.businessId,
        businessName: bizMap.get(s.businessId) ?? 'کسب‌وکار',
        name: s.name,
        description: s.description ?? '',
        durationMinutes: s.durationMinutes,
        price: s.priceToman,
        status: s.status,
        paymentMode: s.paymentMode,
        employeeCount: empCountMap.get(s.id) ?? 0,
        createdAt: s.createdAt.toISO(),
      })),
      meta: result.meta,
    }
  }

  async update(
    actorUserId: string,
    serviceId: string,
    input: AdminUpdateServiceInput,
    ctx?: AuditRequestContext
  ) {
    const service = await Service.query().where('id', serviceId).whereNull('deleted_at').first()
    if (!service) throw AppException.notFound('سرویس پیدا نشد.')

    const beforeState = {
      name: service.name,
      durationMinutes: service.durationMinutes,
      priceToman: service.priceToman,
      status: service.status,
      paymentMode: service.paymentMode,
    }

    if (input.name !== undefined) service.name = input.name.trim()
    if (input.description !== undefined) service.description = input.description?.trim() ?? ''
    if (input.durationMinutes !== undefined) service.durationMinutes = input.durationMinutes
    if (input.price !== undefined) service.priceToman = input.price
    if (input.status !== undefined) service.status = input.status
    if (input.paymentMode !== undefined) service.paymentMode = input.paymentMode

    await service.save()

    await AuditLogger.record({
      actorUserId,
      action: 'admin.service.update',
      targetType: 'service',
      targetId: service.id,
      beforeState,
      afterState: {
        name: service.name,
        durationMinutes: service.durationMinutes,
        priceToman: service.priceToman,
        status: service.status,
        paymentMode: service.paymentMode,
      },
      ...ctx,
    })

    const business = await Business.find(service.businessId)
    return {
      id: service.id,
      businessId: service.businessId,
      businessName: business?.name ?? 'کسب‌وکار',
      name: service.name,
      description: service.description ?? '',
      durationMinutes: service.durationMinutes,
      price: service.priceToman,
      status: service.status,
      paymentMode: service.paymentMode,
      createdAt: service.createdAt.toISO(),
    }
  }

  async setStatus(
    actorUserId: string,
    serviceId: string,
    status: ServiceStatus,
    ctx?: AuditRequestContext
  ) {
    return this.update(actorUserId, serviceId, { status }, ctx)
  }
}
