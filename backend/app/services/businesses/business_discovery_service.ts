import Business from '#models/business'
import BusinessCategory from '#models/business_category'
import BusinessMember from '#models/business_member'
import Service from '#models/service'
import Employee from '#models/employee'
import db from '@adonisjs/lucid/services/db'
import {
  toBookableEmployeeDto,
  toBookableServiceDto,
  toBusinessDto,
  toCategoryDto,
} from '#transformers/domain_transformers'
import { haversineKm, parseLatLng } from '#utils/geo'

export default class BusinessDiscoveryService {
  async listCategories() {
    const rows = await BusinessCategory.query()
      .where('is_active', true)
      .whereNull('deleted_at')
      .orderBy('sort_order', 'asc')
    return rows.map(toCategoryDto)
  }

  async list(query: {
    search?: string
    categoryId?: string
    minRating?: number
    sort?: 'relevance' | 'rating' | 'popular' | 'nearest'
    page?: number
    perPage?: number
  }) {
    const page = Math.max(1, Number(query.page) || 1)
    const perPage = Math.min(100, Math.max(1, Number(query.perPage) || 50))
    const q = Business.query().where('status', 'active').whereNull('deleted_at')
    if (query.categoryId) q.where('category_id', query.categoryId)
    if (query.minRating !== undefined && Number.isFinite(query.minRating) && query.minRating > 0) {
      q.where('rating_average', '>=', query.minRating)
    }
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`
      q.where((builder) => {
        builder.whereILike('name', term).orWhereILike('description', term)
      })
    }
    if (query.sort === 'rating') {
      q.orderBy('rating_average', 'desc').orderBy('rating_count', 'desc')
    } else if (query.sort === 'popular') {
      q.orderBy('rating_count', 'desc').orderBy('rating_average', 'desc')
    } else {
      q.orderBy('name', 'asc')
    }
    const result = await q.paginate(page, perPage)
    return {
      items: result.all().map((b) => toBusinessDto(b)),
      total: result.total,
      page: result.currentPage,
      perPage: result.perPage,
    }
  }

  /**
   * Public detail — only `active` businesses. `pending_review` / `suspended`
   * are owner- or admin-facing only.
   */
  async getById(idOrSlug: string) {
    const business = await Business.query()
      .whereNull('deleted_at')
      .where('status', 'active')
      .where((q) => q.where('id', idOrSlug).orWhere('slug', idOrSlug))
      .first()
    if (!business) return null
    return toBusinessDto(business)
  }

  async listFeatured() {
    const rows = await Business.query()
      .where('status', 'active')
      .whereNull('deleted_at')
      .where('is_featured', true)
      .orderBy('name', 'asc')
      .limit(20)
    return rows.map((b) => toBusinessDto(b))
  }

  async listPopular() {
    const rows = await Business.query()
      .where('status', 'active')
      .whereNull('deleted_at')
      .where('is_popular', true)
      .orderBy('rating_average', 'desc')
      .limit(20)
    return rows.map((b) => toBusinessDto(b))
  }

  /**
   * Nearby requires valid `lat`/`lng`. Without them we return an empty list
   * (honest — no fabricated `distanceKm`). When coords are present, distance
   * is Haversine over businesses that have stored geo.
   */
  async listNearby(query: { lat?: unknown; lng?: unknown; limit?: number } = {}) {
    const origin = parseLatLng(query.lat, query.lng)
    if (!origin) {
      return [] as Array<ReturnType<typeof toBusinessDto> & { distanceKm: number }>
    }

    const rows = await Business.query()
      .where('status', 'active')
      .whereNull('deleted_at')
      .whereNotNull('geo_lat')
      .whereNotNull('geo_lng')
      .limit(200)

    const withDistance = rows
      .map((b) => {
        const lat = Number(b.geoLat)
        const lng = Number(b.geoLng)
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
        const distanceKm = Math.round(haversineKm(origin, { lat, lng }) * 10) / 10
        return { business: b, distanceKm }
      })
      .filter((row): row is { business: (typeof rows)[number]; distanceKm: number } => row !== null)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, Math.min(query.limit ?? 20, 50))

    return withDistance.map(({ business, distanceKm }) => ({
      ...toBusinessDto(business),
      distanceKm,
    }))
  }

  private async assertActiveBusiness(businessId: string) {
    return Business.query()
      .where('id', businessId)
      .where('status', 'active')
      .whereNull('deleted_at')
      .first()
  }

  async listServices(businessId: string) {
    if (!(await this.assertActiveBusiness(businessId))) return []
    const services = await Service.query()
      .where('business_id', businessId)
      .where('status', 'active')
      .whereNull('deleted_at')
      .orderBy('name', 'asc')

    const links = await db
      .from('employee_services')
      .where('business_id', businessId)
      .select('service_id', 'employee_id')

    const byService = new Map<string, string[]>()
    for (const link of links) {
      const list = byService.get(link.service_id) ?? []
      list.push(link.employee_id)
      byService.set(link.service_id, list)
    }

    return services.map((s) => toBookableServiceDto(s, byService.get(s.id) ?? []))
  }

  async listEmployees(businessId: string) {
    if (!(await this.assertActiveBusiness(businessId))) return []
    const employees = await Employee.query()
      .where('business_id', businessId)
      .where('status', 'active')
      .whereNull('deleted_at')
      .orderBy('first_name', 'asc')

    const links = await db
      .from('employee_services')
      .where('business_id', businessId)
      .select('employee_id', 'service_id')

    const byEmployee = new Map<string, string[]>()
    for (const link of links) {
      const list = byEmployee.get(link.employee_id) ?? []
      list.push(link.service_id)
      byEmployee.set(link.employee_id, list)
    }

    return employees.map((e) => toBookableEmployeeDto(e, byEmployee.get(e.id) ?? []))
  }

  async getServiceHistorySnapshot(serviceId: string, userId: string, isAdmin = false) {
    const service = await Service.query().where('id', serviceId).first()
    if (!service) return null
    if (!isAdmin) {
      const hasAccess = await this.hasHistoryAccess(userId, service.businessId, { serviceId })
      if (!hasAccess) return null
    }
    return { name: service.name, durationMinutes: service.durationMinutes }
  }

  async getEmployeeHistorySnapshot(employeeId: string, userId: string, isAdmin = false) {
    const employee = await Employee.query().where('id', employeeId).first()
    if (!employee) return null
    if (!isAdmin && employee.userId !== userId) {
      const hasAccess = await this.hasHistoryAccess(userId, employee.businessId, { employeeId })
      if (!hasAccess) return null
    }
    return { name: employee.displayName }
  }

  private async hasHistoryAccess(
    userId: string,
    businessId: string,
    filter: { serviceId?: string; employeeId?: string }
  ): Promise<boolean> {
    const owned = await Business.query()
      .where('id', businessId)
      .where('owner_user_id', userId)
      .first()
    if (owned) return true
    const ownerMember = await BusinessMember.query()
      .where('business_id', businessId)
      .where('user_id', userId)
      .where('role', 'owner')
      .first()
    if (ownerMember) return true

    const bookingQuery = db
      .from('bookings')
      .where('customer_id', userId)
      .where('business_id', businessId)
    if (filter.serviceId) bookingQuery.where('service_id', filter.serviceId)
    if (filter.employeeId) bookingQuery.where('employee_id', filter.employeeId)
    const booking = await bookingQuery.first()
    return Boolean(booking)
  }
}
