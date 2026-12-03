/**
 * همگام‌سازی پارامترهای صفحه‌بندی، جستجو، مرتب‌سازی و فیلترهای پنل ادمین با URL.
 */
export function useAdminTableQuery<T extends Record<string, string>>(defaults: T) {
  const route = useRoute()
  const router = useRouter()

  const state = reactive({
    page: Math.max(1, Number(route.query.page) || 1),
    perPage: Math.min(100, Math.max(1, Number(route.query.perPage) || 25)),
    q: String(route.query.q ?? ''),
    ...Object.fromEntries(
      Object.entries(defaults).map(([k, v]) => [k, String(route.query[k] ?? v)])
    )
  }) as { page: number; perPage: number; q: string } & T

  function syncUrl() {
    const next: Record<string, string> = {}
    if (state.page > 1) next.page = String(state.page)
    if (state.perPage !== 25) next.perPage = String(state.perPage)
    if (state.q.trim()) next.q = state.q.trim()
    for (const k of Object.keys(defaults)) {
      const val = String((state as Record<string, unknown>)[k] ?? '')
      if (val && val !== defaults[k]) next[k] = val
    }
    router.replace({ query: next })
  }

  function setPage(p: number) {
    state.page = Math.max(1, p)
    syncUrl()
  }

  function setPerPage(pp: number) {
    state.perPage = pp
    state.page = 1
    syncUrl()
  }

  function applyFilter() {
    state.page = 1
    syncUrl()
  }

  function resetFilters() {
    state.page = 1
    state.q = ''
    for (const [k, v] of Object.entries(defaults)) {
      ;(state as Record<string, unknown>)[k] = v
    }
    syncUrl()
  }

  return { state, setPage, setPerPage, applyFilter, resetFilters, syncUrl }
}
