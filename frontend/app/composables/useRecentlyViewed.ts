import type { Business } from '~/types/business'
import type { EntityId } from '~/types/common'

/**
 * تاریخچهٔ مشاهدهٔ کسب‌وکارها — در localStorage ذخیره می‌شود تا بین نشست‌ها باقی بماند.
 *
 * رابط:
 *   items          → فهرست آخرین کسب‌وکارهای دیده‌شده (جدید به کهنه)
 *   trackView(id)  → ثبت مشاهده (تکراری به بالا منتقل می‌شود)
 *   clearHistory() → پاک‌کردن تاریخچه
 */
const STORAGE_KEY = 'wq:recently-viewed'
const MAX_ITEMS = 6

function readStoredIds(): EntityId[] {
  if (!import.meta.client) return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is EntityId => typeof item === 'string').slice(0, MAX_ITEMS)
  }
  catch {
    return []
  }
}

function writeStoredIds(ids: EntityId[]): void {
  if (!import.meta.client) return
  try {
    if (ids.length === 0) {
      window.localStorage.removeItem(STORAGE_KEY)
    }
    else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids))
    }
  }
  catch {
    // Private browsing / quota errors should never break browsing
  }
}

export function useRecentlyViewed() {
  const services = useServices()

  const ids = useState<EntityId[]>(STORAGE_KEY, () => [])
  const hydrated = useState<boolean>(`${STORAGE_KEY}:hydrated`, () => false)
  const items = ref<Business[]>([])
  const loading = ref(false)

  function ensureHydrated() {
    if (!import.meta.client || hydrated.value) return
    hydrated.value = true
    const stored = readStoredIds()
    if (stored.length > 0 && ids.value.length === 0) {
      ids.value = stored
    }
  }

  /** بارگذاری کسب‌وکارها بر اساس شناسه‌های ذخیره‌شده */
  async function refresh() {
    ensureHydrated()
    if (ids.value.length === 0) {
      items.value = []
      return
    }
    loading.value = true
    try {
      const results = await Promise.all(ids.value.map(id => services.businesses.getById(id)))
      items.value = results.filter((b): b is Business => b !== null)
    }
    finally {
      loading.value = false
    }
  }

  /** ثبت مشاهدهٔ یک کسب‌وکار — تکراری حذف و به ابتدا منتقل می‌شود. */
  function trackView(businessId: EntityId) {
    ensureHydrated()
    const current = ids.value.filter(id => id !== businessId)
    const next = [businessId, ...current].slice(0, MAX_ITEMS)
    ids.value = next
    writeStoredIds(next)
    // بدون انتظار — در پس‌زمینه به‌روزرسانی شود
    void refresh()
  }

  function clearHistory() {
    hydrated.value = true
    ids.value = []
    items.value = []
    writeStoredIds([])
  }

  return {
    items,
    loading: readonly(loading),
    hasHistory: computed(() => ids.value.length > 0),
    trackView,
    clearHistory,
    refresh
  }
}
