<script setup lang="ts">
/**
 * ProfileStatsStrip — نوار فشردهٔ آمار سریع در صفحهٔ پروفایل مشتری.
 *
 * سه شاخص یک‌دست با آیکون‌های رنگی ملایم:
 *   - نوبت‌های رزرو شده (کل نوبت‌های ثبت‌شده)
 *   - امتیاز شما
 *   - نوبت‌های گذشته
 */
withDefaults(
  defineProps<{
    totalBooked: number
    points: number
    pastCount: number
    loading?: boolean
  }>(),
  { loading: false }
)
</script>

<template>
  <section class="mt-3" aria-label="آمار سریع حساب">
    <div v-if="loading" class="grid grid-cols-3 gap-2.5">
      <div
        v-for="i in 3"
        :key="i"
        class="flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface px-2.5 py-3 shadow-raised"
      >
        <USkeleton class="size-9 rounded-xl" />
        <USkeleton class="h-4 w-8 rounded" />
        <USkeleton class="h-3 w-16 rounded" />
      </div>
    </div>

    <div v-else class="grid grid-cols-3 gap-2.5">
      <NuxtLink
        to="/bookings"
        class="pressable flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface px-2 py-3 text-center shadow-raised transition-colors hover:border-line-strong"
      >
        <span class="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <UIcon name="i-lucide-calendar-check" class="size-4.5" aria-hidden="true" />
        </span>
        <span class="t-num text-base leading-tight font-bold text-foreground-strong">
          {{ toFaDigits(totalBooked) }}
        </span>
        <span class="text-[11px] leading-snug font-medium text-foreground-secondary">
          نوبت‌های رزرو شده
        </span>
      </NuxtLink>

      <div
        class="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface px-2 py-3 text-center shadow-raised"
      >
        <span class="flex size-9 items-center justify-center rounded-xl bg-warning-soft text-warning">
          <UIcon name="i-lucide-star" class="size-4.5" aria-hidden="true" />
        </span>
        <span class="t-num text-base leading-tight font-bold text-foreground-strong">
          {{ toFaDigits(points) }}
        </span>
        <span class="text-[11px] leading-snug font-medium text-foreground-secondary">
          امتیاز شما
        </span>
      </div>

      <NuxtLink
        to="/bookings"
        class="pressable flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface px-2 py-3 text-center shadow-raised transition-colors hover:border-line-strong"
      >
        <span class="flex size-9 items-center justify-center rounded-xl bg-success-soft text-success">
          <UIcon name="i-lucide-clock-3" class="size-4.5" aria-hidden="true" />
        </span>
        <span class="t-num text-base leading-tight font-bold text-foreground-strong">
          {{ toFaDigits(pastCount) }}
        </span>
        <span class="text-[11px] leading-snug font-medium text-foreground-secondary">
          نوبت‌های گذشته
        </span>
      </NuxtLink>
    </div>
  </section>
</template>
