<script setup lang="ts">
import type { AdminAuditItem, AdminPaginated } from '~/types/admin'
import type { AdminColumn } from '~/components/admin/AdminDataTable.vue'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'گزارش ممیزی | پنل مدیریت' })

const services = useServices()
const { state, setPage, setPerPage, applyFilter, resetFilters } = useAdminTableQuery({
  targetType: '',
  action: '',
  dateFrom: '',
  dateTo: ''
})

const data = ref<AdminPaginated<AdminAuditItem> | null>(null)
const loading = ref(true)
const inspectItem = ref<AdminAuditItem | null>(null)

const columns: AdminColumn[] = [
  { key: 'action', label: 'عملیات' },
  { key: 'targetType', label: 'نوع هدف' },
  { key: 'targetId', label: 'شناسه هدف' },
  { key: 'actorUserId', label: 'انجام‌دهنده' },
  { key: 'createdAt', label: 'زمان' },
  { key: 'details', label: 'داده تغییر', align: 'end' }
]

async function fetchAudit() {
  loading.value = true
  try {
    data.value = await services.admin.listAudit({
      page: state.page,
      perPage: state.perPage,
      q: state.q || undefined,
      targetType: state.targetType || undefined,
      action: state.action || undefined,
      dateFrom: state.dateFrom || undefined,
      dateTo: state.dateTo || undefined
    })
  } finally {
    loading.value = false
  }
}

watch(
  () => [state.page, state.perPage, state.q, state.targetType, state.action, state.dateFrom, state.dateTo],
  () => {
    void fetchAudit()
  },
  { immediate: true }
)
</script>

<template>
  <div>
    <div class="mb-4">
      <h1 class="text-xl font-bold">گزارش ممیزی تغییرناپذیر</h1>
      <p class="mt-0.5 text-xs text-slate-500">ثبت همهٔ اقدامات مدیریتی همراه با وضعیت قبل/بعد و شناسه مدیر</p>
    </div>

    <AdminFilterBar
      v-model="state.q"
      placeholder="جستجو در اکشن، شناسه هدف یا مدیر..."
      :has-active-filters="Boolean(state.targetType || state.action || state.dateFrom || state.dateTo)"
      @submit="applyFilter"
      @reset="resetFilters"
    >
      <select
        v-model="state.targetType"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">همه موجودیت‌ها</option>
        <option value="user">user</option>
        <option value="business">business</option>
        <option value="employee">employee</option>
        <option value="category">category</option>
        <option value="profession">profession</option>
        <option value="booking">booking</option>
        <option value="service">service</option>
        <option value="payment">payment</option>
      </select>

      <input
        v-model="state.dateFrom"
        type="date"
        dir="ltr"
        class="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
      <input
        v-model="state.dateTo"
        type="date"
        dir="ltr"
        class="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
    </AdminFilterBar>

    <AdminDataTable
      :columns="columns"
      :rows="data?.items ?? []"
      :meta="data?.meta"
      :loading="loading"
      @update:page="setPage"
      @update:per-page="setPerPage"
      @row-click="(row) => inspectItem = row as unknown as AdminAuditItem"
    >
      <template #cell-action="{ value }">
        <span class="font-mono text-xs font-semibold text-teal-700 dark:text-teal-300">{{ value }}</span>
      </template>
      <template #cell-targetId="{ value }">
        <span class="font-mono text-xs">{{ String(value).slice(0, 12) }}</span>
      </template>
      <template #cell-actorUserId="{ value }">
        <span class="font-mono text-xs text-slate-500">{{ String(value).slice(0, 12) }}</span>
      </template>
      <template #cell-createdAt="{ value }">
        <span class="text-xs text-slate-500">{{ formatFaDate(value) }}</span>
      </template>
      <template #cell-details="{ row }">
        <button
          type="button"
          class="rounded-lg border border-slate-200 px-2.5 py-1 text-xs dark:border-slate-700"
          @click.stop="inspectItem = row as AdminAuditItem"
        >
          مشاهده Diff
        </button>
      </template>
    </AdminDataTable>

    <Teleport to="body">
      <div v-if="inspectItem" dir="rtl" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
        <div class="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <div class="mb-3 flex items-center justify-between">
            <h3 class="font-mono text-sm font-bold">{{ inspectItem.action }}</h3>
            <button type="button" class="text-slate-400" @click="inspectItem = null">
              <Icon name="i-lucide-x" class="size-4" />
            </button>
          </div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2" dir="ltr">
            <div>
              <div class="mb-1 text-xs font-semibold text-slate-500">beforeState</div>
              <pre class="overflow-x-auto rounded-xl bg-slate-100 p-3 text-[11px] dark:bg-slate-800">{{ JSON.stringify(inspectItem.beforeState, null, 2) }}</pre>
            </div>
            <div>
              <div class="mb-1 text-xs font-semibold text-slate-500">afterState</div>
              <pre class="overflow-x-auto rounded-xl bg-slate-100 p-3 text-[11px] dark:bg-slate-800">{{ JSON.stringify(inspectItem.afterState, null, 2) }}</pre>
            </div>
          </div>
          <div class="mt-3" dir="ltr">
            <div class="mb-1 text-xs font-semibold text-slate-500">payload</div>
            <pre class="overflow-x-auto rounded-xl bg-slate-100 p-3 text-[11px] dark:bg-slate-800">{{ JSON.stringify(inspectItem.payload, null, 2) }}</pre>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
