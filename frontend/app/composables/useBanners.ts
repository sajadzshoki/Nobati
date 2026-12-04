import type { Banner, CreateBannerInput, UpdateBannerInput } from '~/types/banner'
import type { EntityId } from '~/types/common'

/**
 * مدیریت وضعیت بنرها — هم در صفحهٔ خانه (فقط بنرهای فعال) و هم در پنل ادمین.
 */
export function useBanners() {
  const services = useServices()

  const activeBanners = useState<Banner[]>('banners:active', () => [])
  const allBanners = useState<Banner[]>('banners:all', () => [])
  const activeLoading = useState<boolean>('banners:active-loading', () => false)
  const adminLoading = useState<boolean>('banners:admin-loading', () => false)
  const adminError = useState<string | null>('banners:admin-error', () => null)

  async function loadActive(): Promise<void> {
    activeLoading.value = true
    try {
      activeBanners.value = await services.banners.listActive()
    }
    catch {
      // اگر دریافت بنر خطا داد، صفحهٔ خانه خراب نشود
      if (activeBanners.value.length === 0) activeBanners.value = []
    }
    finally {
      activeLoading.value = false
    }
  }

  async function loadAll(): Promise<void> {
    adminLoading.value = true
    adminError.value = null
    try {
      allBanners.value = await services.banners.listAll()
    }
    catch (error) {
      adminError.value = toServiceError(error).message
    }
    finally {
      adminLoading.value = false
    }
  }

  async function createBanner(input: CreateBannerInput): Promise<Banner> {
    const created = await services.banners.create(input)
    await Promise.all([loadAll(), loadActive()])
    return created
  }

  async function updateBanner(id: EntityId, input: UpdateBannerInput): Promise<Banner> {
    const updated = await services.banners.update(id, input)
    await Promise.all([loadAll(), loadActive()])
    return updated
  }

  async function deleteBanner(id: EntityId): Promise<void> {
    await services.banners.remove(id)
    await Promise.all([loadAll(), loadActive()])
  }

  return {
    activeBanners: readonly(activeBanners),
    allBanners: readonly(allBanners),
    activeLoading: readonly(activeLoading),
    adminLoading: readonly(adminLoading),
    adminError: readonly(adminError),
    loadActive,
    loadAll,
    createBanner,
    updateBanner,
    deleteBanner
  }
}
