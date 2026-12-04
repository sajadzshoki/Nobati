import type { Business, BusinessCategory } from '~/types/business'
import type { EntityId } from '~/types/common'
import type { BookableEmployee } from '~/types/employee'
import type { BookableService } from '~/types/service'
import { readDeviceCoords } from '~/utils/device-coords'

/**
 * مدیریت داده‌های صفحهٔ جزئیات کسب‌وکار.
 */
export function useBusinessDetails(businessId: Ref<EntityId> | EntityId) {
  const services = useServices()
  const nuxtApp = tryUseNuxtApp()

  const id = computed(() => typeof businessId === 'string' ? businessId : businessId.value)

  const business = ref<Business | null>(null)
  const category = ref<BusinessCategory | null>(null)
  const businessServices = ref<BookableService[]>([])
  const employees = ref<BookableEmployee[]>([])
  const distance = ref<number | null>(null)

  const loading = ref(false)
  const error = ref(false)

  async function load() {
    if (!id.value) return

    loading.value = true
    error.value = false

    try {
      // بارگذاری موازی (مختصات دستگاه پس از مانت در کلاینت بررسی می‌شود تا SSR/هیدریشن مسدود نشود)
      const fetchAll = () => Promise.all([
        services.businesses.getById(id.value),
        services.businesses.listCategories(),
        services.businesses.listServices(id.value),
        services.businesses.listEmployees(id.value),
        services.businesses.listNearby({})
      ])
      const [biz, categories, svcs, emps, nearbyList] = await (
        nuxtApp ? nuxtApp.runWithContext(fetchAll) : fetchAll()
      )

      business.value = biz
      if (biz) {
        category.value = categories.find(c => c.id === biz.categoryId) ?? null
        const nearbyItem = nearbyList.find(n => n.id === biz.id)
        distance.value = nearbyItem?.distanceKm ?? null
      }

      businessServices.value = svcs
      employees.value = emps
    }
    catch {
      error.value = true
    }
    finally {
      loading.value = false
    }
  }

  async function refreshDistance() {
    if (!import.meta.client || !business.value) return
    const coords = await readDeviceCoords()
    if (!coords) return
    try {
      const nearbyList = await services.businesses.listNearby({
        lat: coords.lat,
        lng: coords.lng
      })
      const nearbyItem = nearbyList.find(n => n.id === business.value?.id)
      distance.value = nearbyItem?.distanceKm ?? distance.value
    }
    catch {
      // فاصلهٔ اولیه حفظ می‌شود
    }
  }

  const hasServices = computed(() => businessServices.value.length > 0)
  const hasEmployees = computed(() => employees.value.length > 0)
  const hasGallery = computed(() => {
    if (!business.value) return false
    const imgs = business.value.gallery ?? []
    return imgs.length > 0 || !!business.value.coverImageUrl
  })

  return {
    business,
    category,
    services: businessServices,
    employees,
    distance,
    loading,
    error,
    hasServices,
    hasEmployees,
    hasGallery,
    load,
    refreshDistance
  }
}
