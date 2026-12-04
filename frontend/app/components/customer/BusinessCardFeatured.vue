<script setup lang="ts">
/**
 * کارت کسب‌وکار ویژه — کارت فشرده با تصویر cover.
 * طراحی‌شده به‌گونه‌ای که در ویوپورت موبایل (~۳۹۰px) حدود ۲٫۵ تا ۳ کارت
 * در ردیف افقی دیده شوند و تمام متادیتای کلیدی (تصویر، نشان تأیید، نشان‌کردن،
 * نام، دسته‌بندی، امتیاز، تعداد نظر و موقعیت) به‌صورت خوانا نمایش یابد.
 */
import type { Business, BusinessCategory } from '~/types/business'

const props = withDefaults(
  defineProps<{
    business: Business
    category?: BusinessCategory | null
    /** اکشن نشان‌کردن روی کاور (خانهٔ مشتری — ذخیره سریع بدون ورود به جزئیات) */
    showSaveAction?: boolean
  }>(),
  { category: null, showSaveAction: false }
)

const { trackView } = useRecentlyViewed()

const categoryName = computed(() => props.category?.name ?? '')
const categoryIcon = computed(() => props.category?.icon ?? 'i-lucide-store')

const imgLoaded = ref(false)
const imgError = ref(false)

function onImgLoad() {
  imgLoaded.value = true
}

function onImgError() {
  imgError.value = true
}

function onTap() {
  trackView(props.business.id)
}

// با عوض‌شدن کسب‌وکار، state نمایش تازه می‌شود
watch(() => props.business.id, () => {
  imgLoaded.value = false
  imgError.value = false
})
</script>

<template>
  <article
    class="group relative w-[8.875rem] sm:w-44 shrink-0 overflow-hidden rounded-2xl border border-line bg-surface transition-colors hover:border-line-strong"
  >
    <NuxtLink
      :to="`/business/${business.id}`"
      class="pressable block"
      :aria-label="`${business.name} — ${categoryName}`"
      @click="onTap"
    >
      <!-- تصویر cover -->
      <div class="relative aspect-[4/3] w-full overflow-hidden bg-surface-muted">
        <!-- Fallback (همیشه در پس‌زمینه) -->
        <div class="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-primary-soft to-surface-muted">
          <UIcon :name="categoryIcon" class="size-8 text-primary/40" />
        </div>

        <!-- تصویر واقعی (فوق fallback) -->
        <img
          v-if="business.coverImageUrl && !imgError"
          :src="business.coverImageUrl"
          :alt="`تصویر ${business.name}`"
          class="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-105"
          :class="imgLoaded ? 'opacity-100' : 'opacity-0'"
          loading="lazy"
          @load="onImgLoad"
          @error="onImgError"
        >

        <!-- گرادیان ملایم بالای تصویر برای خوانایی نشان‌ها -->
        <div
          class="pointer-events-none absolute inset-x-0 top-0 h-11 bg-gradient-to-b from-black/30 to-transparent"
          aria-hidden="true"
        />
      </div>

      <!-- اطلاعات -->
      <div class="flex flex-col gap-1 p-2.5">
        <h3 class="truncate text-[0.8125rem] leading-[1.35] font-semibold text-foreground-strong">
          {{ business.name }}
        </h3>
        <span class="truncate text-[0.6875rem] leading-tight text-foreground-secondary">
          {{ categoryName }}
        </span>
        <div class="mt-0.5 flex min-h-4 items-center">
          <WqRating
            v-if="business.rating.count > 0"
            :value="business.rating.average"
            :count="business.rating.count"
            size="sm"
            compact
          />
          <span v-else class="text-[0.6875rem] text-foreground-muted">جدید</span>
        </div>
        <div class="mt-0.5 flex items-center gap-1 text-foreground-muted">
          <UIcon name="i-lucide-map-pin" class="size-3 shrink-0" aria-hidden="true" />
          <span class="truncate text-[0.6875rem] leading-tight">
            {{ business.address.district }}، {{ business.address.city }}
          </span>
        </div>
      </div>
    </NuxtLink>

    <!-- لایهٔ روی کاور: تأیید و اکشن نشان‌کردن (بیرون از لینک) -->
    <div class="pointer-events-none absolute inset-x-1.5 top-1.5 flex items-start justify-between gap-1">
      <BusinessSaveToggle
        v-if="showSaveAction"
        :business-id="business.id"
        :business="business"
        compact
        class="pointer-events-auto border-transparent bg-surface/90 shadow-xs backdrop-blur-sm"
      />
      <span v-else />
      <span
        v-if="business.isVerified"
        class="pointer-events-none flex shrink-0 items-center gap-0.5 rounded-full bg-surface/90 px-1.5 py-0.5 text-[0.625rem] font-medium text-primary shadow-xs backdrop-blur-sm"
      >
        <UIcon name="i-lucide-circle-check" class="size-2.5" aria-hidden="true" />
        تأییدشده
      </span>
    </div>
  </article>
</template>
