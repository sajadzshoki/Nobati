<script setup lang="ts">
import type { AdminPaginated, AdminServiceItem, ServicePaymentMode } from '~/types/admin'
import type { ServiceStatus } from '~/types/service'
import type { AdminColumn } from '~/components/admin/AdminDataTable.vue'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'سرویس‌های پلتفرم | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()
const { state, setPage, setPerPage, applyFilter, resetFilters } = useAdminTableQuery({
  status: '',
  paymentMode: ''
})

const data = ref<AdminPaginated<AdminServiceItem> | null>(null)
const loading = ref(true)

const editModal = reactive({
  open: false,
  id: '',
  name: '',
  durationMinutes: 30,
  price: 0,
  status: 'active' as ServiceStatus,
  paymentMode: 'inherit' as ServicePaymentMode,
  saving: false
})

const columns: AdminColumn[] = [
  { key: 'name', label: 'نام سرویس' },
  { key: 'businessName', label: 'کسب‌وکار' },
  { key: 'durationMinutes', label: 'مدت' },
  { key: 'price', label: 'قیمت' },
  { key: 'paymentMode', label: 'پرداخت' },
  { key: 'status', label: 'وضعیت' },
  { key: 'actions', label: 'عملیات', align: 'end' }
]

async function fetchServices() {
  loading.value = true
  try {
    data.value = await services.admin.listServices({
      page: state.page,
      perPage: state.perPage,
      q: state.q || undefined,
      status: (state.status || undefined) as ServiceStatus | undefined,
      paymentMode: (state.paymentMode || undefined) as ServicePaymentMode | undefined
    })
  } finally {
    loading.value = false
  }
}

function openEdit(s: AdminServiceItem) {
  Object.assign(editModal, {
    open: true,
    id: s.id,
    name: s.name,
    durationMinutes: s.durationMinutes,
    price: s.price,
    status: s.status,
    paymentMode: s.paymentMode,
    saving: false
  })
}

async function save() {
  editModal.saving = true
  try {
    await services.admin.updateService(editModal.id, {
      name: editModal.name,
      durationMinutes: Number(editModal.durationMinutes),
      price: Number(editModal.price),
      status: editModal.status,
      paymentMode: editModal.paymentMode
    })
    toast.success('سرویس بروزرسانی شد.')
    editModal.open = false
    await fetchServices()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در ویرایش سرویس')
  } finally {
    editModal.saving = false
  }
}

watch(
  () => [state.page, state.perPage, state.q, state.status, state.paymentMode],
  () => {
    void fetchServices()
  },
  { immediate: true }
)
</script>

<template>
  <div>
    <div class="mb-4">
      <h1 class="text-xl font-bold">مدیریت سرویس‌ها</h1>
      <p class="mt-0.5 text-xs text-slate-500">فهرست سرویس‌های کل کسب‌وکارها و ویرایش سریع تعرفه یا وضعیت</p>
    </div>

    <AdminFilterBar
      v-model="state.q"
      placeholder="جستجوی نام یا توضیح سرویس..."
      :has-active-filters="Boolean(state.status || state.paymentMode)"
      @submit="applyFilter"
      @reset="resetFilters"
    >
      <select
        v-model="state.status"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">همه وضعیت‌ها</option>
        <option value="active">فعال</option>
        <option value="inactive">غیرفعال</option>
      </select>

      <select
        v-model="state.paymentMode"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">همه شیوه‌های پرداخت</option>
        <option value="inherit">ارث‌بری از کسب‌وکار</option>
        <option value="at_venue">در محل</option>
        <option value="online_zarinpal">آنلاین زرین‌پال</option>
      </select>
    </AdminFilterBar>

    <AdminDataTable
      :columns="columns"
      :rows="data?.items ?? []"
      :meta="data?.meta"
      :loading="loading"
      @update:page="setPage"
      @update:per-page="setPerPage"
    >
      <template #cell-durationMinutes="{ value }">
        <span class="text-xs">{{ toFaDigits(value) }} دقیقه</span>
      </template>
      <template #cell-price="{ value }">
        <span class="text-xs font-medium">{{ formatToman(value) }}</span>
      </template>
      <template #cell-status="{ value }">
        <span
          :class="[
            'rounded-full px-2.5 py-0.5 text-xs font-medium',
            value === 'active'
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'bg-slate-100 text-slate-600 dark:bg-slate-800'
          ]"
        >
          {{ value === 'active' ? 'فعال' : 'غیرفعال' }}
        </span>
      </template>
      <template #cell-actions="{ row }">
        <button
          type="button"
          class="rounded-lg border border-slate-200 px-2.5 py-1 text-xs dark:border-slate-700"
          @click.stop="openEdit(row as AdminServiceItem)"
        >
          ویرایش
        </button>
      </template>
    </AdminDataTable>

    <Teleport to="body">
      <div v-if="editModal.open" dir="rtl" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
        <form
          class="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          @submit.prevent="save"
        >
          <h3 class="text-base font-bold">ویرایش سرویس</h3>
          <div>
            <label class="mb-1 block text-xs">نام سرویس</label>
            <input v-model="editModal.name" required type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="mb-1 block text-xs">مدت (دقیقه)</label>
              <input v-model.number="editModal.durationMinutes" type="number" min="5" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
            </div>
            <div>
              <label class="mb-1 block text-xs">قیمت (تومان)</label>
              <input v-model.number="editModal.price" type="number" min="0" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="mb-1 block text-xs">وضعیت</label>
              <select v-model="editModal.status" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="active">فعال</option>
                <option value="inactive">غیرفعال</option>
              </select>
            </div>
            <div>
              <label class="mb-1 block text-xs">پرداخت</label>
              <select v-model="editModal.paymentMode" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="inherit">ارث‌بری</option>
                <option value="at_venue">در محل</option>
                <option value="online_zarinpal">آنلاین</option>
              </select>
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="rounded-xl border border-slate-200 px-4 py-2 text-xs" @click="editModal.open = false">انصراف</button>
            <button type="submit" :disabled="editModal.saving" class="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              {{ editModal.saving ? 'در حال ذخیره...' : 'ذخیره' }}
            </button>
          </div>
        </form>
      </div>
    </Teleport>
  </div>
</template>
