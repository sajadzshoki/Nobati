import type { Business, BusinessCategory } from '~/types/business'
import type { EntityId } from '~/types/common'
import { readDeviceCoords } from '~/utils/device-coords'

const SEARCH_PER_PAGE = 20

/**
 * اجرای جستجو: خواندن صفحه‌بندی‌شده از سرویس با فیلتر/مرتب‌سازی سمت سرور +
 * فاصلهٔ مکانی برای حالت‌های «نزدیک من» و «مرتب‌سازی نزدیک‌ترین».
 */
export function useSearch() {
  const services = useServices()
  const nuxtApp = tryUseNuxtApp()
  const { debouncedQuery, categoryId, sort, filters } = useSearchState()

  const results = ref<Business[]>([])
  const loading = ref(false)
  const loadingMore = ref(false)
  const error = ref<string | null>(null)
  const total = ref(0)
  const page = ref(1)
  const searched = ref(false)

  const categories = ref<BusinessCategory[]>([])
  const categoriesLoading = ref(false)

  // فاصله‌ها، برای فیلتر «نزدیک من» و مرتب‌سازی «نزدیک‌ترین»
  const distances = ref<Record<EntityId, number>>({})

  async function loadCategories() {
    if (categories.value.length > 0) return
    categoriesLoading.value = true
    try {
      categories.value = await services.businesses.listCategories()
    }
    catch {
      // بی‌صدا
    }
    finally {
      categoriesLoading.value = false
    }
  }

  async function resolveDistancesIfNeeded(): Promise<void> {
    if (!filters.value.nearbyOnly && sort.value !== 'nearest') return
    const coords = await readDeviceCoords()
    const nearbyQuery = coords ? { lat: coords.lat, lng: coords.lng } : {}
    const nearbyList = await (
      nuxtApp
        ? nuxtApp.runWithContext(() => services.businesses.listNearby(nearbyQuery))
        : services.businesses.listNearby(nearbyQuery)
    )
    const distMap: Record<EntityId, number> = {}
    nearbyList.forEach((b) => { distMap[b.id] = b.distanceKm })
    distances.value = distMap
  }

  function applyLocalPostProcessing(items: Business[]): Business[] {
    let out = [...items]
    if (filters.value.minRating !== null) {
      out = out.filter(b => b.rating.average >= filters.value.minRating!)
    }
    if (filters.value.nearbyOnly) {
      out = out.filter(b => distances.value[b.id] !== undefined)
    }
    if (sort.value === 'nearest') {
      out.sort((a, b) => {
        const distA = distances.value[a.id] ?? Infinity
        const distB = distances.value[b.id] ?? Infinity
        return distA - distB
      })
    }
    else if (sort.value === 'rating') {
      out.sort((a, b) => b.rating.average - a.rating.average)
    }
    else if (sort.value === 'popular') {
      out.sort((a, b) => (b.rating.count * b.rating.average) - (a.rating.count * a.rating.average))
    }
    return out
  }

  async function executeSearch() {
    loading.value = true
    error.value = null
    searched.value = true
    page.value = 1

    try {
      const query = debouncedQuery.value.trim()
      const [paginated] = await Promise.all([
        services.businesses.list({
          search: query || undefined,
          categoryId: categoryId.value || undefined,
          minRating: filters.value.minRating ?? undefined,
          sort: sort.value,
          page: 1,
          perPage: SEARCH_PER_PAGE
        }),
        resolveDistancesIfNeeded()
      ])

      const processed = applyLocalPostProcessing(paginated.items)
      results.value = processed
      total.value = filters.value.nearbyOnly ? processed.length : paginated.total
    }
    catch (err) {
      error.value = toServiceError(err).message || 'دریافت نتیجه‌ها ممکن نشد.'
      results.value = []
      total.value = 0
    }
    finally {
      loading.value = false
    }
  }

  async function loadMore() {
    if (loadingMore.value || !hasMore.value) return
    loadingMore.value = true
    try {
      const nextPage = page.value + 1
      const query = debouncedQuery.value.trim()
      const paginated = await services.businesses.list({
        search: query || undefined,
        categoryId: categoryId.value || undefined,
        minRating: filters.value.minRating ?? undefined,
        sort: sort.value,
        page: nextPage,
        perPage: SEARCH_PER_PAGE
      })
      page.value = nextPage
      const existingIds = new Set(results.value.map(r => r.id))
      const appended = applyLocalPostProcessing(
        paginated.items.filter(item => !existingIds.has(item.id))
      )
      results.value = applyLocalPostProcessing([...results.value, ...appended])
      total.value = filters.value.nearbyOnly ? results.value.length : paginated.total
    }
    catch (err) {
      error.value = toServiceError(err).message || 'دریافت بقیهٔ نتیجه‌ها ممکن نشد.'
    }
    finally {
      loadingMore.value = false
    }
  }

  const hasResults = computed(() => results.value.length > 0)
  const hasMore = computed(() => !filters.value.nearbyOnly && results.value.length < total.value)
  const isInitial = computed(() => !searched.value && !loading.value)

  return {
    results,
    loading,
    loadingMore,
    error,
    total,
    hasMore,
    searched,
    categories,
    categoriesLoading,
    distances,
    hasResults,
    isInitial,
    executeSearch,
    loadMore,
    loadCategories
  }
}
