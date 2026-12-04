<script setup lang="ts">
/**
 * کاروسل بنرهای تبلیغاتی صفحهٔ خانه — زیر دسته‌بندی‌ها.
 *
 * ویژگی‌ها:
 *   - فقط بنرهای فعال (`active === true`) را به ترتیب `order` نمایش می‌دهد
 *   - پشتیبانی از لمس (swipe)، دکمه‌های قبلی/بعدی و نشانگر نقطه‌ای
 *   - حرکت خودکار ملایم وقتی بیش از ۱ بنر فعال وجود دارد (توقف هنگام هاور/لمس)
 *   - اگر `title` اختیاری خالی باشد، فقط تصویر بنر بدون روکش متنی نمایش داده می‌شود
 *   - اگر `link` داشته باشد، به مسیر داخلی (`/search`) یا لینک خارجی هدایت می‌کند
 */
import type { Banner } from '~/types/banner'

const props = withDefaults(
  defineProps<{
    banners: readonly Banner[]
    loading?: boolean
  }>(),
  {
    loading: false
  }
)

const activeIndex = ref(0)
const isPaused = ref(false)
let timer: ReturnType<typeof setInterval> | null = null
let touchStartX = 0

const hasMultiple = computed(() => props.banners.length > 1)

watch(
  () => props.banners.length,
  (len) => {
    if (len === 0) activeIndex.value = 0
    else if (activeIndex.value >= len) activeIndex.value = 0
  }
)

function goTo(index: number) {
  const len = props.banners.length
  if (len <= 0) return
  activeIndex.value = ((index % len) + len) % len
}

function next() {
  goTo(activeIndex.value + 1)
}

function prev() {
  goTo(activeIndex.value - 1)
}

function startAutoPlay() {
  stopAutoPlay()
  if (!import.meta.client || !hasMultiple.value) return
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  timer = setInterval(() => {
    if (!isPaused.value) next()
  }, 5500)
}

function stopAutoPlay() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}

watch(hasMultiple, () => {
  startAutoPlay()
})

onMounted(() => {
  startAutoPlay()
})

onBeforeUnmount(() => {
  stopAutoPlay()
})

function onTouchStart(event: TouchEvent) {
  isPaused.value = true
  touchStartX = event.touches[0]?.clientX ?? 0
}

function onTouchEnd(event: TouchEvent) {
  const endX = event.changedTouches[0]?.clientX ?? touchStartX
  const delta = endX - touchStartX
  if (Math.abs(delta) > 36 && hasMultiple.value) {
    // در RTL، کشیدن به راست = اسلاید بعدی، کشیدن به چپ = اسلاید قبلی
    if (delta > 0) next()
    else prev()
  }
  isPaused.value = false
}

function isExternalLink(link: string): boolean {
  return /^https?:\/\//i.test(link)
}

function handleBannerClick(banner: Banner) {
  const link = banner.link?.trim()
  if (!link) return
  if (isExternalLink(link)) {
    window.open(link, '_blank', 'noopener,noreferrer')
    return
  }
  void navigateTo(link)
}
</script>

<template>
  <section
    v-if="loading || banners.length > 0"
    class="mt-6"
    aria-label="بنرهای پیشنهادی"
  >
    <!-- اسکلت بارگذاری -->
    <div
      v-if="loading && banners.length === 0"
      class="aspect-[16/7] w-full animate-pulse rounded-2xl bg-surface-muted"
    />

    <!-- کاروسل -->
    <div
      v-else
      class="group relative overflow-hidden rounded-2xl border border-line-subtle bg-surface shadow-xs"
      @mouseenter="isPaused = true"
      @mouseleave="isPaused = false"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
    >
      <!-- ترک اسلایدها (LTR برای ثبات کامل translate3d در همهٔ مرورگرها) -->
      <div
        dir="ltr"
        class="flex transition-transform duration-500 ease-out"
        :style="{ transform: `translate3d(-${activeIndex * 100}%, 0, 0)` }"
      >
        <div
          v-for="banner in banners"
          :key="banner.id"
          dir="rtl"
          class="relative w-full shrink-0"
        >
          <component
            :is="banner.link ? 'button' : 'div'"
            :type="banner.link ? 'button' : undefined"
            class="relative block aspect-[16/7] w-full overflow-hidden text-start focus-visible:outline-none"
            :class="banner.link ? 'cursor-pointer' : ''"
            :aria-label="banner.title || 'بنر تبلیغاتی نوبتی'"
            @click="handleBannerClick(banner)"
          >
            <img
              :src="banner.image"
              :alt="banner.title || 'بنر تبلیغاتی نوبتی'"
              class="size-full object-cover transition-transform duration-500"
              :class="banner.link ? 'group-hover:scale-[1.01]' : ''"
            >

            <!-- روکش متن اختیاری (فقط وقتی title ثبت شده باشد) -->
            <div
              v-if="banner.title"
              class="pointer-events-none absolute inset-0 flex flex-col justify-center bg-gradient-to-l from-slate-950/65 via-slate-950/20 to-transparent p-4 sm:p-5"
            >
              <div class="max-w-[58%] sm:max-w-[55%]">
                <p class="text-sm font-bold leading-snug text-white drop-shadow-sm sm:text-base">
                  {{ banner.title }}
                </p>
                <span
                  v-if="banner.link"
                  class="mt-2 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-primary-600 shadow-xs"
                >
                  <span>مشاهده</span>
                  <UIcon name="i-lucide-arrow-left" class="size-3" />
                </span>
              </div>
            </div>
          </component>
        </div>
      </div>

      <!-- دکمه‌های قبلی / بعدی (فقط با بیش از ۱ بنر) -->
      <template v-if="hasMultiple">
        <button
          type="button"
          class="pressable absolute start-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-xs transition-opacity hover:bg-black/55 sm:opacity-0 sm:group-hover:opacity-100"
          aria-label="بنر قبلی"
          @click.stop="prev"
        >
          <UIcon name="i-lucide-chevron-right" class="size-4" />
        </button>

        <button
          type="button"
          class="pressable absolute end-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-xs transition-opacity hover:bg-black/55 sm:opacity-0 sm:group-hover:opacity-100"
          aria-label="بنر بعدی"
          @click.stop="next"
        >
          <UIcon name="i-lucide-chevron-left" class="size-4" />
        </button>

        <!-- نشانگر اسلایدها -->
        <div
          class="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/25 px-2 py-1 backdrop-blur-xs"
        >
          <button
            v-for="(banner, idx) in banners"
            :key="banner.id"
            type="button"
            class="h-1.5 rounded-full transition-all duration-300"
            :class="idx === activeIndex ? 'w-4 bg-white' : 'w-1.5 bg-white/55 hover:bg-white/80'"
            :aria-label="`رفتن به بنر ${toFaDigits(idx + 1)}`"
            :aria-current="idx === activeIndex ? 'true' : undefined"
            @click.stop="goTo(idx)"
          />
        </div>
      </template>
    </div>
  </section>
</template>
