<script setup lang="ts">
/**
 * شبکهٔ دسته‌بندی‌ها — الگوی افقی اسکرول برای موبایل.
 * هر دسته شامل رندر سه‌بعدی شفاف + نام فارسی است و تپ آن به صفحهٔ جستجو
 * با فیلتر دسته هدایت می‌کند.
 */
import type { BusinessCategory } from '~/types/business'

withDefaults(
  defineProps<{
    categories: BusinessCategory[]
    loading?: boolean
  }>(),
  { loading: false }
)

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
  <!-- Skeleton حالت بارگذاری -->
  <div v-if="loading" class="-mx-4 flex gap-3 overflow-hidden px-4" aria-hidden="true">
    <div
      v-for="n in 6"
      :key="n"
      class="flex w-[4.625rem] shrink-0 flex-col items-center gap-2"
    >
      <USkeleton class="size-16 rounded-2xl" />
      <USkeleton class="h-3 w-14 rounded" />
    </div>
  </div>

  <!-- فهرست دسته‌بندی‌ها — اسکرول افقی -->
  <div v-else class="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 no-scrollbar">
    <NuxtLink
      v-for="cat in categories"
      :key="cat.id"
      :to="{ path: '/search', query: { category: cat.id } }"
      class="pressable group flex w-[4.625rem] shrink-0 flex-col items-center gap-2"
      :aria-label="`دسته‌بندی: ${cat.name}`"
    >
      <span
        class="relative flex size-16 items-center justify-center overflow-hidden rounded-2xl border border-line bg-surface p-2 transition-all duration-200 group-hover:border-primary-border group-hover:bg-primary-soft/60"
      >
        <img
          v-if="imageFor(cat)"
          :src="imageFor(cat)!"
          :alt="cat.name"
          class="size-full object-contain drop-shadow-[0_4px_8px_rgba(16,20,24,0.12)] transition-transform duration-200 group-hover:scale-105 dark:drop-shadow-[0_6px_12px_rgba(0,0,0,0.45)]"
          loading="lazy"
          decoding="async"
          @error="onImageError(cat.id)"
        >
        <UIcon
          v-else
          :name="cat.icon"
          class="size-6 text-foreground-secondary transition-colors group-hover:text-primary"
        />
      </span>
      <span class="t-caption line-clamp-2 text-center leading-tight font-medium text-foreground-secondary transition-colors group-hover:text-foreground">
        {{ cat.name }}
      </span>
    </NuxtLink>
  </div>
</template>
