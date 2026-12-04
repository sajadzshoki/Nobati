<script setup lang="ts">
const open = defineModel<boolean>('open', { default: false })
const reason = defineModel<string>('reason', { default: '' })

withDefaults(
  defineProps<{
    title: string
    description: string
    confirmLabel?: string
    cancelLabel?: string
    tone?: 'primary' | 'danger'
    withReason?: boolean
    reasonLabel?: string
    reasonPlaceholder?: string
    loading?: boolean
  }>(),
  {
    confirmLabel: 'تایید',
    cancelLabel: 'انصراف',
    tone: 'primary',
    withReason: false,
    reasonLabel: 'توضیح / دلیل (اختیاری)',
    reasonPlaceholder: 'یادداشت ممیزی...',
    loading: false
  }
)

const emit = defineEmits<{
  confirm: []
}>()
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      dir="rtl"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div
        class="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <h3 class="text-base font-bold text-slate-900 dark:text-white">{{ title }}</h3>
        <p class="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {{ description }}
        </p>

        <div v-if="withReason" class="mt-4">
          <label class="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
            {{ reasonLabel }}
          </label>
          <textarea
            v-model="reason"
            rows="3"
            :placeholder="reasonPlaceholder"
            class="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-sm outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <div class="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            class="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
            :disabled="loading"
            @click="open = false"
          >
            {{ cancelLabel }}
          </button>
          <button
            type="button"
            :disabled="loading"
            :class="[
              'rounded-xl px-4 py-2 text-xs font-semibold text-white transition disabled:opacity-50',
              tone === 'danger' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-teal-600 hover:bg-teal-700'
            ]"
            @click="emit('confirm')"
          >
            {{ loading ? 'در حال انجام...' : confirmLabel }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
