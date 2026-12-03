<script setup lang="ts">
import type { AdminPaginationMeta } from '~/types/admin'

export interface AdminColumn {
  key: string
  label: string
  sortable?: boolean
  align?: 'start' | 'end' | 'center'
}

const props = withDefaults(
  defineProps<{
    columns: AdminColumn[]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    rows: any[]
    meta?: AdminPaginationMeta | null
    loading?: boolean
    emptyText?: string
    sortBy?: string
    sortOrder?: 'asc' | 'desc'
    rowKey?: string
  }>(),
  {
    meta: null,
    loading: false,
    emptyText: 'موردی یافت نشد.',
    sortBy: '',
    sortOrder: 'desc',
    rowKey: 'id'
  }
)

const emit = defineEmits<{
  'update:page': [page: number]
  'update:perPage': [perPage: number]
  'sort': [key: string]
  'row-click': [row: Record<string, unknown>]
}>()

const hasPrev = computed(() => (props.meta?.page ?? 1) > 1)
const hasNext = computed(() => (props.meta?.page ?? 1) < (props.meta?.lastPage ?? 1))
</script>

<template>
  <div
    class="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900"
  >
    <div class="overflow-x-auto">
      <table class="w-full border-collapse text-right text-sm">
        <thead>
          <tr class="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
            <th
              v-for="col in columns"
              :key="col.key"
              class="whitespace-nowrap px-4 py-3"
              :class="{
                'text-center': col.align === 'center',
                'text-left': col.align === 'end'
              }"
            >
              <button
                v-if="col.sortable"
                type="button"
                class="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white"
                @click="emit('sort', col.key)"
              >
                <span>{{ col.label }}</span>
                <Icon
                  v-if="sortBy === col.key"
                  :name="sortOrder === 'asc' ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'"
                  class="size-3.5 text-teal-600"
                />
                <Icon v-else name="i-lucide-arrow-up-down" class="size-3 opacity-40" />
              </button>
              <span v-else>{{ col.label }}</span>
            </th>
          </tr>
        </thead>

        <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
          <tr v-if="loading">
            <td :colspan="columns.length" class="px-4 py-10 text-center text-slate-400">
              در حال بارگذاری...
            </td>
          </tr>

          <tr v-else-if="rows.length === 0">
            <td :colspan="columns.length" class="px-4 py-10 text-center text-slate-400">
              {{ emptyText }}
            </td>
          </tr>

          <tr
            v-for="row in rows"
            v-else
            :key="String(row[rowKey])"
            class="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
            @click="emit('row-click', row)"
          >
            <td
              v-for="col in columns"
              :key="col.key"
              class="px-4 py-3 align-middle"
              :class="{
                'text-center': col.align === 'center',
                'text-left': col.align === 'end'
              }"
            >
              <slot :name="`cell-${col.key}`" :row="row" :value="row[col.key]">
                {{ row[col.key] ?? '—' }}
              </slot>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Pagination footer -->
    <div
      v-if="meta"
      class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400"
    >
      <div class="flex items-center gap-2">
        <span>مجموع: {{ toFaDigits(meta.total) }} مورد</span>
        <span>·</span>
        <span>صفحه {{ toFaDigits(meta.page) }} از {{ toFaDigits(meta.lastPage) }}</span>
      </div>

      <div class="flex items-center gap-2">
        <select
          :value="meta.perPage"
          class="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
          @change="emit('update:perPage', Number(($event.target as HTMLSelectElement).value))"
        >
          <option :value="10">۱۰ ردیف</option>
          <option :value="25">۲۵ ردیف</option>
          <option :value="50">۵۰ ردیف</option>
        </select>

        <button
          type="button"
          :disabled="!hasPrev"
          class="rounded-lg border border-slate-200 px-2.5 py-1 font-medium disabled:opacity-40 dark:border-slate-700"
          @click="emit('update:page', meta.page - 1)"
        >
          قبلی
        </button>
        <button
          type="button"
          :disabled="!hasNext"
          class="rounded-lg border border-slate-200 px-2.5 py-1 font-medium disabled:opacity-40 dark:border-slate-700"
          @click="emit('update:page', meta.page + 1)"
        >
          بعدی
        </button>
      </div>
    </div>
  </div>
</template>
