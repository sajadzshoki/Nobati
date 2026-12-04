<script setup lang="ts">
/**
 * اسکلت بارگذاری کارت ویژه — هماهنگ با اندازهٔ فشردهٔ کارت واقعی.
 */
withDefaults(
  defineProps<{ count?: number }>(),
  { count: 4 }
)
</script>

<template>
  <div
    v-for="n in count"
    :key="n"
    class="w-[8.875rem] sm:w-44 shrink-0 overflow-hidden rounded-2xl border border-line bg-surface"
    aria-hidden="true"
  >
    <USkeleton class="aspect-[4/3] w-full rounded-none" />
    <div class="flex flex-col gap-1.5 p-2.5">
      <USkeleton class="h-4 w-28 rounded" />
      <USkeleton class="h-3 w-16 rounded" />
      <USkeleton class="h-3 w-20 rounded" />
      <USkeleton class="mt-0.5 h-3 w-24 rounded" />
    </div>
  </div>
</template>
