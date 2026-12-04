import type { Business, BusinessCategory, BusinessWithDistance } from '~/types/business'
import type { DeviceLocationStatus } from '~/utils/device-coords'
import { requestDeviceLocation } from '~/utils/device-coords'

/**
 * composable اصلی صفحهٔ خانهٔ مشتری — تمام بخش‌های کشف را یک‌جا مدیریت می‌کند.
 *
 * هر بخش state مستقل دارد (loading/error/data) تا خرابی یک بخش بقیه را
 * مختل نکند. بارگذاری‌ها موازی انجام می‌شوند.
 */
interface SectionState<T> {
  data: Ref<T>
  loading: Ref<boolean>
  error: Ref<boolean>
}

function useSectionState<T>(initial: T): SectionState<T> {
  return {
    data: ref(initial) as Ref<T>,
    loading: ref(false),
    error: ref(false)
  }
}

export function useCustomerDiscovery() {
  const services = useServices()
  const nuxtApp = tryUseNuxtApp()

  const categories = useSectionState<BusinessCategory[]>([])
  const featured = useSectionState<Business[]>([])
  const popular = useSectionState<Business[]>([])
  const nearby = useSectionState<BusinessWithDistance[]>([])
  const userCoords = ref<{ lat: number, lng: number } | null>(null)
  const locationStatus = ref<DeviceLocationStatus>('idle')

  /** آیا هیچ‌کدام از بخش‌ها در حال بارگذاری است؟ */
  const isInitialLoading = computed(
    () => categories.loading.value || (featured.loading.value && popular.loading.value && nearby.loading.value)
  )

  async function loadCategories() {
    categories.loading.value = true
    categories.error.value = false
    try {
      categories.data.value = await services.businesses.listCategories()
    }
    catch {
      categories.error.value = true
    }
    finally {
      categories.loading.value = false
    }
  }

  async function loadFeatured() {
    featured.loading.value = true
    featured.error.value = false
    try {
      featured.data.value = await services.businesses.listFeatured()
    }
    catch {
      featured.error.value = true
    }
    finally {
      featured.loading.value = false
    }
  }

  async function loadPopular() {
    popular.loading.value = true
    popular.error.value = false
    try {
      popular.data.value = await services.businesses.listPopular()
    }
    catch {
      popular.error.value = true
    }
    finally {
      popular.loading.value = false
    }
  }

  async function loadNearby() {
    nearby.loading.value = true
    nearby.error.value = false
    try {
      nearby.data.value = await (
        nuxtApp
          ? nuxtApp.runWithContext(() => services.businesses.listNearby({}))
          : services.businesses.listNearby({})
      )
    }
    catch {
      nearby.error.value = true
    }
    finally {
      nearby.loading.value = false
    }
  }

  /** به‌روزرسانی فاصلهٔ «نزدیک شما» با مختصات مرورگر بدون مسدودکردن هیدریشن. */
  async function refreshNearbyWithCoords() {
    if (!import.meta.client) return
    locationStatus.value = 'requesting'
    const result = await requestDeviceLocation()
    locationStatus.value = result.status
    if (!result.coords) return
    userCoords.value = result.coords
    try {
      nearby.data.value = await services.businesses.listNearby({
        lat: result.coords.lat,
        lng: result.coords.lng
      })
    }
    catch {
      // نتیجهٔ اولیهٔ بدون مختصات حفظ می‌شود
    }
  }

  /** بارگذاری اولیه — همهٔ بخش‌ها موازی */
  async function loadAll() {
    await Promise.all([
      loadCategories(),
      loadFeatured(),
      loadPopular(),
      loadNearby()
    ])
  }

  /** تلاش مجدد یک بخش خاص */
  async function retrySection(key: 'categories' | 'featured' | 'popular' | 'nearby') {
    switch (key) {
      case 'categories':
        await loadCategories()
        break
      case 'featured':
        await loadFeatured()
        break
      case 'popular':
        await loadPopular()
        break
      case 'nearby':
        await loadNearby()
        break
    }
  }

  return {
    categories,
    featured,
    popular,
    nearby,
    userCoords,
    locationStatus,
    isInitialLoading,
    loadAll,
    refreshNearbyWithCoords,
    retrySection
  }
}
