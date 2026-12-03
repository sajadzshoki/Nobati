<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: string
    placeholder?: string
    hasActiveFilters?: boolean
  }>(),
  {
    placeholder: 'جستجو...',
    hasActiveFilters: false
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'submit': []
  'reset': []
}>()

let timer: ReturnType<typeof setTimeout> | null = null

function onInput(val: string) {
  emit('update:modelValue', val)
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => emit('submit'), 320)
}
</script>

<template>
  <div
    class="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
  >
    <div class="relative min-w-52 flex-1">
      <Icon
        name="i-lucide-search"
        class="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-400"
      />
      <input
        :value="props.modelValue"
        type="search"
        :placeholder="placeholder"
        class="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-sm outline-none focus:border-teal-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800"
        @input="onInput(($event.target as HTMLInputElement).value)"
        @keydown.enter.prevent="emit('submit')"
      >
    </div>

    <slot />

    <button
      v-if="hasActiveFilters || modelValue.trim()"
      type="button"
      class="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
      @click="emit('reset')"
    >
      <Icon name="i-lucide-rotate-ccw" class="size-3.5" />
      <span>پاک کردن فیلتر</span>
    </button>
  </div>
</template>
