<script setup lang="ts">
/**
 * حالت اولیهٔ جستجو — قبل از سرچ کردن.
 * دسته‌بندی‌های محبوب (با تصویر سه‌بعدی شفاف) و پیشنهادها را نمایش می‌دهد.
 */
import type { Business, BusinessCategory } from '~/types/business'

defineProps<{
  categories: BusinessCategory[]
  popularBusinesses: Business[]
  loading?: boolean
}>()

const failedImages = ref<Record<string, boolean>>({})

function imageFor(cat: BusinessCategory): string | null {
  if (failedImages.value[cat.id]) return null
  return getCategoryImage(cat)
}

function onImageError(id: string) {
  failedImages.value = { ...failedImages.value, [id]: true }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <!-- دسته‌بندی‌های محبوب -->
    <section v-if="categories.length > 0">
      <h2 class="t-section mb-3 text-foreground-strong">دسته‌بندی‌ها</h2>
      <div class="grid grid-cols-3 gap-2.5">
        <NuxtLink
          v-for="cat in categories"
          :key="cat.id"
          :to="{ path: '/search', query: { category: cat.id } }"
          class="pressable group flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface p-3 text-center transition-colors hover:border-primary-border hover:bg-primary-soft/35"
          :aria-label="`دسته‌بندی: ${cat.name}`"
        >
          <span class="flex size-12 items-center justify-center rounded-xl bg-surface-muted/75 p-1.5 transition-colors group-hover:bg-primary-soft">
            <img
              v-if="imageFor(cat)"
              :src="imageFor(cat)!"
              :alt="cat.name"
              class="size-full object-contain drop-shadow-[0_4px_8px_rgba(16,20,24,0.12)] transition-transform duration-200 group-hover:scale-105 dark:drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
              loading="lazy"
              decoding="async"
              @error="onImageError(cat.id)"
            >
            <UIcon v-else :name="cat.icon" class="size-5 text-primary" />
          </span>
          <span class="t-caption font-medium text-foreground-secondary group-hover:text-foreground">
            {{ cat.name }}
          </span>
        </NuxtLink>
      </div>
    </section>

    <!-- کسب‌وکارهای محبوب -->
    <section v-if="popularBusinesses.length > 0">
      <h2 class="t-section mb-3 text-foreground-strong">محبوب‌ترین‌ها</h2>
      <div class="flex flex-col gap-3">
        <NuxtLink
          v-for="biz in popularBusinesses"
          :key="biz.id"
          :to="`/business/${biz.id}`"
          class="pressable flex items-center gap-3 rounded-xl border border-line bg-surface p-3 transition-colors hover:border-line-strong"
        >
          <div class="relative size-14 shrink-0 overflow-hidden rounded-lg bg-surface-muted">
            <img
              v-if="biz.coverImageUrl"
              :src="biz.coverImageUrl"
              :alt="`تصویر ${biz.name}`"
              class="size-full object-cover"
              loading="lazy"
            >
          </div>
          <div class="min-w-0 flex-1">
            <h3 class="t-h3 truncate text-foreground">{{ biz.name }}</h3>
            <WqRating
              v-if="biz.rating.count > 0"
              :value="biz.rating.average"
              :count="biz.rating.count"
              size="sm"
              compact
            />
          </div>
          <UIcon name="i-lucide-chevron-left" class="size-4 text-foreground-muted" />
        </NuxtLink>
      </div>
    </section>

    <!-- بارگذاری -->
    <div v-if="loading" class="flex flex-col gap-3">
      <USkeleton v-for="n in 3" :key="n" class="h-20 rounded-xl" />
    </div>
  </div>
</template>
