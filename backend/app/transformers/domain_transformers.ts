import type Business from '#models/business'
import type Service from '#models/service'
import type Employee from '#models/employee'
import type Booking from '#models/booking'
import type BusinessCategory from '#models/business_category'
import availabilityConfig from '#config/availability'
import bookingConfig from '#config/booking'

export function toBusinessDto(b: Business, category?: BusinessCategory | null) {
  return {
    id: b.id,
    slug: b.slug,
    name: b.name,
    categoryId: b.categoryId,
    description: b.description,
    phone: b.phone ?? undefined,
    address: {
      city: b.city,
      district: b.district,
      ...(b.street ? { street: b.street } : {}),
      ...(b.geoLat !== null && b.geoLng !== null
        ? { geo: { lat: Number(b.geoLat), lng: Number(b.geoLng) } }
        : {}),
    },
    coverImageUrl: b.coverImageUrl,
    logoUrl: b.logoUrl,
    gallery: b.gallery ?? [],
    rating: { average: Number(b.ratingAverage), count: b.ratingCount },
    isVerified: b.isVerified,
    status: b.status,
    cancelMinMinutesBeforeStart:
      b.cancelMinMinutesBeforeStart ?? bookingConfig.cancelMinMinutesBeforeStart,
    bookingHorizonDays: availabilityConfig.horizonDays,
    createdAt: b.createdAt.toISO()!,
    ...(category ? {/* category resolved separately by callers that need it */} : {}),
  }
}

export function toOwnedBusinessDto(b: Business, category?: BusinessCategory | null) {
  return {
    ...toBusinessDto(b, category),
    ownerUserId: b.ownerUserId,
    timezone: b.timezone,
    concurrentCapacity: b.concurrentCapacity,
    paymentMode: b.paymentMode,
    cancelMinMinutesBeforeStart: b.cancelMinMinutesBeforeStart,
  }
}

export function toBookableServiceDto(s: Service, employeeIds: string[] = []) {
  return {
    id: s.id,
    businessId: s.businessId,
    name: s.name,
    ...(s.description ? { description: s.description } : {}),
    price: s.priceToman,
    durationMinutes: s.durationMinutes,
    employeeIds,
    status: s.status,
    createdAt: s.createdAt?.toISO() ?? undefined,
    updatedAt: s.updatedAt?.toISO() ?? undefined,
  }
}

export function toBookableEmployeeDto(e: Employee, serviceIds: string[]) {
  return {
    id: e.id,
    businessId: e.businessId,
    displayName: e.displayName,
    ...(e.title ? { title: e.title } : {}),
    avatarUrl: e.avatarUrl,
    status: e.status,
    serviceIds,
  }
}

export function toBookingDto(
  b: Booking,
  extra?: {
    businessName?: string | null
    categoryName?: string | null
    cancelMinMinutesBeforeStart?: number
  }
) {
  return {
    id: b.id,
    customerId: b.customerId,
    businessId: b.businessId,
    ...(extra?.businessName ? { businessName: extra.businessName } : {}),
    ...(extra?.categoryName ? { categoryName: extra.categoryName } : {}),
    ...(extra?.cancelMinMinutesBeforeStart !== undefined
      ? { cancelMinMinutesBeforeStart: extra.cancelMinMinutesBeforeStart }
      : {}),
    serviceId: b.serviceId,
    ...(b.employeeId ? { employeeId: b.employeeId } : {}),
    start: b.startAt.toISO()!,
    end: b.endAt.toISO()!,
    status: b.status,
    price: b.priceToman,
    serviceSnapshot: {
      name: b.serviceNameSnapshot,
      durationMinutes: b.serviceDurationSnapshot,
    },
    ...(b.employeeNameSnapshot ? { employeeSnapshot: { name: b.employeeNameSnapshot } } : {}),
    ...(b.notes ? { notes: b.notes } : {}),
    ...(b.cancelledBy ? { cancelledBy: b.cancelledBy } : {}),
    ...(b.cancellationReason ? { cancelReason: b.cancellationReason } : {}),
    createdAt: b.createdAt.toISO()!,
    /** Backend extension — frontend may ignore until Api* maps it. */
    paymentStatus: b.paymentStatus,
  }
}

export function toCategoryDto(c: BusinessCategory) {
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    icon: c.icon,
  }
}
