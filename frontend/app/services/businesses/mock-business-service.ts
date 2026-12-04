import type { Business, BusinessCategory, BusinessWithDistance } from '~/types/business'
import type { EntityId, Paginated } from '~/types/common'
import type { BookableEmployee } from '~/types/employee'
import { toBookableEmployee } from '~/types/employee'
import type { BookableService } from '~/types/service'
import type { BookingEmployeeSnapshot, BookingServiceSnapshot } from '~/types/booking'
import { assignedEmployeeIds, resolveBookingEmployeeSnapshot, resolveBusinessEmployees } from '~/services/mocks/employee-state'
import { resolveBookingServiceSnapshot, resolveBusinessServices } from '~/services/mocks/service-state'
import { ServiceError } from '~/utils/errors'
import { MOCK_BUSINESSES, MOCK_CATEGORIES, MOCK_DISTANCES, MOCK_SERVICES } from '~/services/mocks/businesses'
import type { BusinessListQuery, BusinessService, NearbyQuery } from './business-service'

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export class MockBusinessService implements BusinessService {
  private readonly flags = useMockFlags()

  async list(query: BusinessListQuery = {}): Promise<Paginated<Business>> {
    await delay()
    if (this.flags.forceError.value) throw ServiceError.network()
    if (this.flags.forceEmpty.value) {
      return { items: [], total: 0, page: query.page ?? 1, perPage: query.perPage ?? 10 }
    }

    const page = query.page ?? 1
    const perPage = query.perPage ?? 10
    const search = query.search?.trim()

    let items = MOCK_BUSINESSES.filter(b => b.status === 'active')
    if (query.categoryId) {
      items = items.filter(b => b.categoryId === query.categoryId)
    }
    if (query.minRating !== undefined && query.minRating > 0) {
      items = items.filter(b => b.rating.average >= query.minRating!)
    }
    if (search) {
      const lowerSearch = search.toLowerCase()
      // جستجو در نام/توضیح کسب‌وکار + نام خدمات
      const serviceBizIds = MOCK_SERVICES
        .filter(s => s.name.toLowerCase().includes(lowerSearch))
        .map(s => s.businessId)

      items = items.filter(
        b =>
          b.name.includes(search) ||
          b.description.includes(search) ||
          serviceBizIds.includes(b.id)
      )
    }

    if (query.sort === 'rating') {
      items = [...items].sort((a, b) => b.rating.average - a.rating.average)
    }
    else if (query.sort === 'popular') {
      items = [...items].sort((a, b) => (b.rating.count * b.rating.average) - (a.rating.count * a.rating.average))
    }

    const start = (page - 1) * perPage
    return {
      items: items.slice(start, start + perPage),
      total: items.length,
      page,
      perPage
    }
  }

  async getById(id: EntityId): Promise<Business | null> {
    await delay(200)
    return MOCK_BUSINESSES.find(b => b.id === id) ?? null
  }

  async listCategories(): Promise<BusinessCategory[]> {
    await delay(150)
    if (this.flags.forceError.value) throw ServiceError.network()
    return MOCK_CATEGORIES
  }

  async listFeatured(): Promise<Business[]> {
    await delay(300)
    if (this.flags.forceError.value) throw ServiceError.network()
    // کسب‌وکارهای تاییدشده با امتیاز بالا
    return MOCK_BUSINESSES
      .filter(b => b.status === 'active' && b.isVerified)
      .sort((a, b) => b.rating.average - a.rating.average)
      .slice(0, 5)
  }

  async listPopular(): Promise<Business[]> {
    await delay(250)
    if (this.flags.forceError.value) throw ServiceError.network()
    // محبوب‌ترین‌ها بر اساس تعداد نظر × میانگین امتیاز
    return MOCK_BUSINESSES
      .filter(b => b.status === 'active')
      .sort((a, b) => (b.rating.average * b.rating.count) - (a.rating.average * a.rating.count))
      .slice(0, 5)
  }

  async listNearby(query?: NearbyQuery): Promise<BusinessWithDistance[]> {
    await delay(350)
    if (this.flags.forceError.value) throw ServiceError.network()

    if (
      query?.lat !== undefined &&
      query?.lng !== undefined &&
      Number.isFinite(query.lat) &&
      Number.isFinite(query.lng)
    ) {
      const originLat = query.lat
      const originLng = query.lng
      return MOCK_BUSINESSES
        .filter(b => b.status === 'active' && b.address.geo !== undefined)
        .map((b) => {
          const geo = b.address.geo!
          const dist = haversineKm(originLat, originLng, geo.lat, geo.lng)
          return {
            ...b,
            distanceKm: Math.round(dist * 10) / 10
          }
        })
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, 5)
    }

    // Mock keeps sample distances when coords are absent (local demo only).
    return MOCK_BUSINESSES
      .filter(b => b.status === 'active' && MOCK_DISTANCES[b.id] !== undefined)
      .map(b => ({
        ...b,
        distanceKm: MOCK_DISTANCES[b.id] ?? 0
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 5)
  }

  async listServices(businessId: EntityId): Promise<BookableService[]> {
    await delay(200)
    // «قابل رزرو بودن» همین‌جا تصمیم گرفته می‌شود (نه در UI): فهرست مشتری فقط
    // سرویس‌های active است و همان حالتی است که مدیر تغییرش می‌دهد.
    return resolveBusinessServices(businessId)
      .filter(s => s.status === 'active')
      // `employeeIds` نمای مشتق‌شده است، نه دادهٔ دوم: منبع رابطه،
      // `serviceIds` روی رکورد پرسنل است (فاز ۱۰) — فقط «فهرست فعال» این‌جا
      // ساخته می‌شود تا کارت سرویس و گام انتخاب پرسنل یک چیز را ببینند.
      .map(s => ({ ...s, employeeIds: assignedEmployeeIds(businessId, s.id) }))
  }

  async getServiceForHistory(serviceId: EntityId): Promise<BookingServiceSnapshot | null> {
    // بدون فلگ‌های شبیه‌سازی: این خواندن «تاریخچه» است، نه فهرست کشف/رزرو.
    await delay(150)
    return resolveBookingServiceSnapshot({ serviceId })
  }

  async listEmployees(businessId: EntityId): Promise<BookableEmployee[]> {
    await delay(200)
    // همان دلتای مدیر (فاز ۱۰) خوانده می‌شود، با فیلتر «قابل رزرو بودن» و
    // برش به نمای مشتری (بی‌شمارهٔ تماس، بی‌شناسهٔ حساب).
    return resolveBusinessEmployees(businessId)
      .filter(e => e.status === 'active')
      .map(toBookableEmployee)
  }

  async getEmployeeForHistory(employeeId: EntityId): Promise<BookingEmployeeSnapshot | null> {
    // بدون فلگ‌های شبیه‌سازی: این خواندن «تاریخچه» است، نه فهرست کشف/رزرو.
    await delay(150)
    return resolveBookingEmployeeSnapshot({ employeeId })
  }
}
