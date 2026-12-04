<script setup lang="ts">
/**
 * خانهٔ مشتری — تجربهٔ اصلی کشف و شروع رزرو.
 *
 * سلسله‌مراتب اطلاعات:
 *   ۱. خوش‌آمدگویی شخصی + اعلان
 *   ۲. نقطهٔ ورود جستجو
 *   ۳. دسته‌بندی‌ها (اسکرول افقی)
 *   ۴. کاروسل بنرهای تبلیغاتی
 *   ۵. پیشنهاد برای شما (کارت‌های ویژه افقی)
 *   ۶. محبوب‌ترین‌ها (لیست فشرده)
 *   ۷. نزدیک شما (نقشه نشان + لیست فشرده + فاصله)
 *   ۸. اخیراً دیده‌اید (فقط وقتی تاریخچه وجود دارد)
 */
definePageMeta({ access: 'public', header: false })
useHead({ title: 'خانه' })

const {
  categories,
  featured,
  popular,
  nearby,
  userCoords,
  locationStatus,
  loadAll,
  refreshNearbyWithCoords,
  retrySection
} = useCustomerDiscovery()

const {
  activeBanners,
  activeLoading: bannersLoading,
  loadActive: loadActiveBanners
} = useBanners()

const { items: recentlyViewed, loading: recentLoading, hasHistory, refresh: refreshRecent } = useRecentlyViewed()
const route = useRoute()

// بارگذاری اولیه بدون مسدودکردن هیدریشن روی مختصات GPS
await Promise.all([
  loadAll(),
  loadActiveBanners(),
  refreshRecent()
])

onMounted(() => {
  void refreshNearbyWithCoords()
})

// بازیابی هنگام بازگشت به صفحه
watch(() => route.path, async (newPath) => {
  if (newPath === '/') {
    await Promise.all([refreshRecent(), loadActiveBanners()])
  }
})

// پیدا کردن دسته برای هر کسب‌وکار
const categoryMap = computed(() => {
  const map = new Map(categories.data.value.map(c => [c.id, c]))
  return map
})

function getCategoryForBiz(categoryId: string) {
  return categoryMap.value.get(categoryId) ?? null
}


</script>

<template>
  <div class="pb-4">
    <!-- ۱. هدر خوش‌آمدگویی -->
    <CustomerHomeHeader />

    <!-- ۲. نقطهٔ ورود جستجو -->
    <div class="mt-5">
      <SearchEntry />
    </div>

    <!-- ۳. دسته‌بندی‌ها -->
    <section class="mt-7">
      <h2 class="t-section mb-3 text-foreground-strong">دسته‌بندی‌ها</h2>
      <CategoryGrid
        :categories="categories.data.value"
        :loading="categories.loading.value"
      />
      <!-- خطای دسته‌بندی‌ها -->
      <div v-if="categories.error.value && !categories.loading.value" class="mt-2 text-center">
        <WqButton variant="tertiary" size="sm" icon="i-lucide-rotate-ccw" @click="retrySection('categories')">
          تلاش مجدد
        </WqButton>
      </div>
    </section>

    <!-- ۴. کاروسل بنرهای تبلیغاتی -->
    <HomeBannerCarousel
      :banners="activeBanners"
      :loading="bannersLoading"
    />

    <!-- ۵. پیشنهاد برای شما -->
    <DiscoverySection
      title="پیشنهاد برای شما"
      :loading="featured.loading.value"
      :error="featured.error.value"
      :empty="!featured.loading.value && !featured.error.value && featured.data.value.length === 0"
      action-label="مشاهده همه"
      action-to="/search"
      @retry="retrySection('featured')"
    >
      <template v-if="featured.loading.value">
        <div class="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 no-scrollbar">
          <BusinessCardFeaturedSkeleton :count="4" />
        </div>
      </template>
      <template v-else>
        <div class="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 no-scrollbar">
          <BusinessCardFeatured
            v-for="biz in featured.data.value"
            :key="biz.id"
            :business="biz"
            :category="getCategoryForBiz(biz.categoryId)"
            show-save-action
          />
        </div>
      </template>
    </DiscoverySection>

    <!-- ۶. محبوب‌ترین‌ها -->
    <DiscoverySection
      title="محبوب‌ترین‌ها"
      :loading="popular.loading.value"
      :error="popular.error.value"
      :empty="!popular.loading.value && !popular.error.value && popular.data.value.length === 0"
      action-label="مشاهده همه"
      action-to="/search"
      @retry="retrySection('popular')"
    >
      <template v-if="popular.loading.value">
        <BusinessCardCompactSkeleton :count="3" />
      </template>
      <template v-else>
        <div class="flex flex-col gap-3">
          <BusinessCardCompact
            v-for="biz in popular.data.value"
            :key="biz.id"
            :business="biz"
            :category="getCategoryForBiz(biz.categoryId)"
          />
        </div>
      </template>
    </DiscoverySection>

    <!-- ۷. نزدیک شما (نقشه نشان + کسب‌وکارهای نزدیک) -->
    <DiscoverySection
      title="نزدیک شما"
      :loading="nearby.loading.value"
      :error="nearby.error.value"
      :empty="false"
      action-label="مشاهده همه"
      action-to="/search"
      @retry="retrySection('nearby')"
    >
      <template v-if="nearby.loading.value">
        <div class="mb-3 h-60 w-full animate-pulse rounded-2xl bg-surface-muted sm:h-68" />
        <BusinessCardCompactSkeleton :count="3" />
      </template>
      <template v-else>
        <NearbyMap
          :businesses="nearby.data.value"
          :user-coords="userCoords"
          :location-status="locationStatus"
          @request-location="refreshNearbyWithCoords"
        />

        <div v-if="nearby.data.value.length > 0" class="flex flex-col gap-3">
          <BusinessCardCompact
            v-for="biz in nearby.data.value"
            :key="biz.id"
            :business="biz"
            :category="getCategoryForBiz(biz.categoryId)"
            :show-distance="true"
            :distance-km="biz.distanceKm"
          />
        </div>
        <div
          v-else
          class="flex items-center justify-center rounded-xl border border-dashed border-line bg-surface-muted px-4 py-5"
        >
          <p class="t-body-sm text-foreground-muted">
            برای نمایش نزدیک‌ترین کسب‌وکارها، دسترسی موقعیت مکانی را فعال کنید.
          </p>
        </div>
      </template>
    </DiscoverySection>

    <!-- ۸. اخیراً دیده‌اید — فقط وقتی تاریخچه وجود دارد -->
    <DiscoverySection
      v-if="hasHistory || recentLoading"
      title="اخیراً دیده‌اید"
      :loading="recentLoading"
    >
      <div class="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 no-scrollbar">
        <BusinessCardFeatured
          v-for="biz in recentlyViewed"
          :key="biz.id"
          :business="biz"
          :category="getCategoryForBiz(biz.categoryId)"
          show-save-action
        />
      </div>
    </DiscoverySection>
  </div>
</template>
