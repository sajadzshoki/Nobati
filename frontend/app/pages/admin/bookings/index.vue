<script setup lang="ts">
import type { AdminBookingDetail, AdminBookingItem, AdminPaginated } from '~/types/admin'
import type { BookingStatus } from '~/types/booking'
import type { AdminColumn } from '~/components/admin/AdminDataTable.vue'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'مدیریت نوبت‌ها | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()
const { state, setPage, setPerPage, applyFilter, resetFilters } = useAdminTableQuery({
  status: '',
  conflictsOnly: ''
})

const data = ref<AdminPaginated<AdminBookingItem> | null>(null)
const loading = ref(true)

const selectedDetail = ref<AdminBookingDetail | null>(null)
const detailOpen = ref(false)

const cancelModal = reactive({ open: false, id: '', reason: '', loading: false })
const rescheduleModal = reactive({ open: false, id: '', start: '', end: '', loading: false })

const columns: AdminColumn[] = [
  { key: 'customerName', label: 'مشتری' },
  { key: 'businessName', label: 'کسب‌وکار / سرویس' },
  { key: 'start', label: 'زمان نوبت' },
  { key: 'status', label: 'وضعیت' },
  { key: 'paymentStatus', label: 'پرداخت' },
  { key: 'actions', label: 'عملیات', align: 'end' }
]

async function fetchBookings() {
  loading.value = true
  try {
    data.value = await services.admin.listBookings({
      page: state.page,
      perPage: state.perPage,
      q: state.q || undefined,
      status: (state.status || undefined) as BookingStatus | undefined,
      conflictsOnly: state.conflictsOnly === 'true' ? true : undefined
    })
  } finally {
    loading.value = false
  }
}

async function openDetail(id: string) {
  try {
    selectedDetail.value = await services.admin.getBooking(id)
    detailOpen.value = true
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در بارگذاری نوبت')
  }
}

function openReschedule(b: AdminBookingItem) {
  rescheduleModal.id = b.id
  rescheduleModal.start = b.start.slice(0, 16)
  rescheduleModal.end = b.end.slice(0, 16)
  rescheduleModal.open = true
}

async function confirmCancel() {
  cancelModal.loading = true
  try {
    await services.admin.cancelBooking(cancelModal.id, cancelModal.reason || undefined)
    toast.success('نوبت لغو شد.')
    cancelModal.open = false
    await fetchBookings()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'لغو نوبت ناموفق بود.')
  } finally {
    cancelModal.loading = false
  }
}

async function submitReschedule() {
  rescheduleModal.loading = true
  try {
    await services.admin.rescheduleBooking(
      rescheduleModal.id,
      new Date(rescheduleModal.start).toISOString(),
      new Date(rescheduleModal.end).toISOString()
    )
    toast.success('زمان نوبت جابه‌جا شد.')
    rescheduleModal.open = false
    await fetchBookings()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'تداخل یا خطا در تغییر زمان نوبت')
  } finally {
    rescheduleModal.loading = false
  }
}

watch(
  () => [state.page, state.perPage, state.q, state.status, state.conflictsOnly],
  () => {
    void fetchBookings()
  },
  { immediate: true }
)
</script>

<template>
  <div>
    <div class="mb-4">
      <h1 class="text-xl font-bold">مدیریت نوبت‌ها و تداخل‌ها</h1>
      <p class="mt-0.5 text-xs text-slate-500">نظارت سراسری بر نوبت‌ها، شناسایی تداخل زمانی و مداخله پشتیبانی</p>
    </div>

    <AdminFilterBar
      v-model="state.q"
      placeholder="جستجوی مشتری، کسب‌وکار یا خدمت..."
      :has-active-filters="Boolean(state.status || state.conflictsOnly)"
      @submit="applyFilter"
      @reset="resetFilters"
    >
      <select
        v-model="state.status"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">همه وضعیت‌ها</option>
        <option value="pending">در انتظار</option>
        <option value="confirmed">تاییدشده</option>
        <option value="completed">انجام‌شده</option>
        <option value="cancelled">لغوشده</option>
        <option value="no_show">عدم حضور</option>
      </select>

      <label class="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700">
        <input
          type="checkbox"
          :checked="state.conflictsOnly === 'true'"
          @change="state.conflictsOnly = ($event.target as HTMLInputElement).checked ? 'true' : ''; applyFilter()"
        >
        <span>فقط تداخل‌های زمانی</span>
      </label>
    </AdminFilterBar>

    <AdminDataTable
      :columns="columns"
      :rows="data?.items ?? []"
      :meta="data?.meta"
      :loading="loading"
      @update:page="setPage"
      @update:per-page="setPerPage"
      @row-click="(row) => openDetail(String(row.id))"
    >
      <template #cell-customerName="{ row }">
        <div class="font-medium">{{ row.customerName }}</div>
        <div class="font-mono text-[11px] text-slate-400" dir="ltr">{{ row.customerPhone }}</div>
      </template>
      <template #cell-businessName="{ row }">
        <div class="font-medium">{{ row.businessName }}</div>
        <div class="text-xs text-slate-500">{{ row.serviceName }}</div>
      </template>
      <template #cell-start="{ row }">
        <div class="text-xs">{{ formatFaDate(row.start) }}</div>
        <span
          v-if="row.hasConflict"
          class="mt-1 inline-block rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
        >
          تداخل زمانی!
        </span>
      </template>
      <template #cell-actions="{ row }">
        <div class="flex justify-end gap-1.5">
          <button
            type="button"
            class="rounded-lg border border-slate-200 px-2 py-1 text-xs dark:border-slate-700"
            @click.stop="openDetail(String(row.id))"
          >
            جزئیات
          </button>
          <button
            v-if="row.status === 'pending' || row.status === 'confirmed'"
            type="button"
            class="rounded-lg border border-amber-300 px-2 py-1 text-xs text-amber-700"
            @click.stop="openReschedule(row as AdminBookingItem)"
          >
            جابه‌جایی
          </button>
          <button
            v-if="row.status === 'pending' || row.status === 'confirmed'"
            type="button"
            class="rounded-lg border border-rose-200 px-2 py-1 text-xs text-rose-600"
            @click.stop="cancelModal = { open: true, id: String(row.id), reason: '', loading: false }"
          >
            لغو
          </button>
        </div>
      </template>
    </AdminDataTable>

    <!-- Booking Detail & Timeline Modal -->
    <Teleport to="body">
      <div v-if="detailOpen && selectedDetail" dir="rtl" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
        <div class="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <div class="mb-3 flex items-center justify-between">
            <h3 class="text-base font-bold">جزئیات نوبت</h3>
            <button type="button" class="text-slate-400" @click="detailOpen = false">
              <Icon name="i-lucide-x" class="size-4" />
            </button>
          </div>
          <div class="space-y-2 text-xs">
            <div><span class="text-slate-500">مشتری:</span> {{ selectedDetail.customerName }} ({{ selectedDetail.customerPhone }})</div>
            <div><span class="text-slate-500">کسب‌وکار:</span> {{ selectedDetail.businessName }}</div>
            <div><span class="text-slate-500">خدمت:</span> {{ selectedDetail.serviceName }} — {{ formatToman(selectedDetail.price) }}</div>
            <div><span class="text-slate-500">وضعیت:</span> {{ selectedDetail.status }} · پرداخت: {{ selectedDetail.paymentStatus }}</div>
          </div>

          <h4 class="mt-4 mb-2 text-xs font-bold text-slate-600">تاریخچه رویدادها</h4>
          <div class="space-y-1.5 text-xs">
            <div
              v-for="ev in selectedDetail.events"
              :key="ev.id"
              class="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
            >
              <span class="font-mono font-medium">{{ ev.eventType }}</span>
              <span class="text-slate-400">{{ formatFaDate(ev.createdAt) }}</span>
            </div>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Reschedule Modal -->
    <Teleport to="body">
      <div v-if="rescheduleModal.open" dir="rtl" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
        <form
          class="w-full max-w-md space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          @submit.prevent="submitReschedule"
        >
          <h3 class="text-base font-bold">تغییر زمان نوبت</h3>
          <div>
            <label class="mb-1 block text-xs">زمان شروع (ISO محلی)</label>
            <input v-model="rescheduleModal.start" required type="datetime-local" dir="ltr" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
          </div>
          <div>
            <label class="mb-1 block text-xs">زمان پایان</label>
            <input v-model="rescheduleModal.end" required type="datetime-local" dir="ltr" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" class="rounded-xl border border-slate-200 px-4 py-2 text-xs" @click="rescheduleModal.open = false">انصراف</button>
            <button type="submit" :disabled="rescheduleModal.loading" class="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white">
              {{ rescheduleModal.loading ? 'در حال ثبت...' : 'ذخیره زمان جدید' }}
            </button>
          </div>
        </form>
      </div>
    </Teleport>

    <AdminConfirmModal
      v-model:open="cancelModal.open"
      v-model:reason="cancelModal.reason"
      title="لغو نوبت توسط مدیر"
      description="در صورت پرداخت آنلاین، نوبت به صف استرداد (needs_refund) منتقل می‌شود."
      tone="danger"
      confirm-label="لغو نوبت"
      with-reason
      :loading="cancelModal.loading"
      @confirm="confirmCancel"
    />
  </div>
</template>
