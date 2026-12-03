<script setup lang="ts">
import type { AdminPaginated, AdminPaymentItem, AdminPaymentOpsDetail, AdminPaymentStatus } from '~/types/admin'
import type { AdminColumn } from '~/components/admin/AdminDataTable.vue'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'پرداخت‌ها و استرداد | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()
const { state, setPage, setPerPage, applyFilter, resetFilters } = useAdminTableQuery({
  status: ''
})

const data = ref<AdminPaginated<AdminPaymentItem> | null>(null)
const loading = ref(true)

const opsOpen = ref(false)
const opsDetail = ref<AdminPaymentOpsDetail | null>(null)
const opsNote = ref('')
const opsLoading = ref(false)

const columns: AdminColumn[] = [
  { key: 'userName', label: 'کاربر' },
  { key: 'businessName', label: 'کسب‌وکار / خدمت' },
  { key: 'amount', label: 'مبلغ' },
  { key: 'refId', label: 'کد پیگیری' },
  { key: 'status', label: 'وضعیت' },
  { key: 'createdAt', label: 'تاریخ' },
  { key: 'actions', label: 'عملیات', align: 'end' }
]

async function fetchPayments() {
  loading.value = true
  try {
    data.value = await services.admin.listPayments({
      page: state.page,
      perPage: state.perPage,
      q: state.q || undefined,
      status: (state.status || undefined) as AdminPaymentStatus | undefined
    })
  } finally {
    loading.value = false
  }
}

async function openOps(id: string) {
  try {
    opsDetail.value = await services.admin.getPayment(id)
    opsNote.value = ''
    opsOpen.value = true
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در دریافت اطلاعات پرداخت')
  }
}

async function attemptRefund() {
  if (!opsDetail.value) return
  opsLoading.value = true
  try {
    opsDetail.value = await services.admin.attemptRefund(opsDetail.value.id, opsNote.value || undefined)
    toast.success('استرداد انجام یا ثبت شد.')
    opsNote.value = ''
    await fetchPayments()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در استرداد')
  } finally {
    opsLoading.value = false
  }
}

async function saveNote() {
  if (!opsDetail.value || !opsNote.value.trim()) return
  opsLoading.value = true
  try {
    opsDetail.value = await services.admin.addPaymentNote(opsDetail.value.id, opsNote.value.trim())
    toast.success('یادداشت عملیات ثبت شد.')
    opsNote.value = ''
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در ثبت یادداشت')
  } finally {
    opsLoading.value = false
  }
}

watch(
  () => [state.page, state.perPage, state.q, state.status],
  () => {
    void fetchPayments()
  },
  { immediate: true }
)
</script>

<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold">پرداخت‌ها و عملیات استرداد</h1>
        <p class="mt-0.5 text-xs text-slate-500">مشاهده همه تراکنش‌ها، پیگیری صف استرداد (needs_refund) و ثبت یادداشت مالی</p>
      </div>
      <button
        type="button"
        class="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
        @click="state.status = state.status === 'needs_refund' ? '' : 'needs_refund'; applyFilter()"
      >
        {{ state.status === 'needs_refund' ? 'نمایش همه تراکنش‌ها' : 'فقط نیازمند استرداد' }}
      </button>
    </div>

    <AdminFilterBar
      v-model="state.q"
      placeholder="جستجو با کد پیگیری (RefId)، نام یا موبایل..."
      :has-active-filters="Boolean(state.status)"
      @submit="applyFilter"
      @reset="resetFilters"
    >
      <select
        v-model="state.status"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">همه وضعیت‌ها</option>
        <option value="needs_refund">نیازمند استرداد</option>
        <option value="paid">پرداخت‌شده</option>
        <option value="refunded">مستردشده</option>
        <option value="failed">ناموفق</option>
        <option value="expired">منقضی</option>
        <option value="cancelled">لغوشده</option>
      </select>
    </AdminFilterBar>

    <AdminDataTable
      :columns="columns"
      :rows="data?.items ?? []"
      :meta="data?.meta"
      :loading="loading"
      @update:page="setPage"
      @update:per-page="setPerPage"
      @row-click="(row) => openOps(String(row.id))"
    >
      <template #cell-userName="{ row }">
        <div class="font-medium">{{ row.userName }}</div>
        <div class="font-mono text-[11px] text-slate-400" dir="ltr">{{ row.userPhone }}</div>
      </template>
      <template #cell-businessName="{ row }">
        <div class="text-xs font-medium">{{ row.businessName || '—' }}</div>
        <div class="text-[11px] text-slate-400">{{ row.serviceName }}</div>
      </template>
      <template #cell-amount="{ value }">
        <span class="text-xs font-semibold">{{ formatToman(value) }}</span>
      </template>
      <template #cell-refId="{ value }">
        <span class="font-mono text-xs">{{ value || '—' }}</span>
      </template>
      <template #cell-createdAt="{ value }">
        <span class="text-xs text-slate-500">{{ formatFaDate(value) }}</span>
      </template>
      <template #cell-actions="{ row }">
        <button
          type="button"
          class="rounded-lg border border-slate-200 px-2.5 py-1 text-xs dark:border-slate-700"
          @click.stop="openOps(String(row.id))"
        >
          عملیات
        </button>
      </template>
    </AdminDataTable>

    <Teleport to="body">
      <div v-if="opsOpen && opsDetail" dir="rtl" class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
        <div class="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
          <div class="mb-3 flex items-center justify-between">
            <h3 class="text-base font-bold">جزئیات و عملیات پرداخت</h3>
            <button type="button" class="text-slate-400" @click="opsOpen = false">
              <Icon name="i-lucide-x" class="size-4" />
            </button>
          </div>
          <div class="space-y-1.5 text-xs">
            <div><span class="text-slate-500">مبلغ:</span> {{ formatToman(opsDetail.amount) }}</div>
            <div><span class="text-slate-500">وضعیت:</span> {{ opsDetail.status }}</div>
            <div><span class="text-slate-500">RefId:</span> <span class="font-mono">{{ opsDetail.refId || '—' }}</span></div>
            <div><span class="text-slate-500">Authority:</span> <span class="font-mono">{{ opsDetail.authority }}</span></div>
          </div>

          <div class="mt-4 space-y-2">
            <textarea
              v-model="opsNote"
              rows="2"
              placeholder="یادداشت مالی یا توضیح استرداد..."
              class="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <div class="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                :disabled="opsLoading || !opsNote.trim()"
                class="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium disabled:opacity-50 dark:border-slate-700"
                @click="saveNote"
              >
                ثبت یادداشت
              </button>
              <button
                v-if="opsDetail.status === 'needs_refund'"
                type="button"
                :disabled="opsLoading"
                class="rounded-xl bg-amber-600 px-4 py-1.5 text-xs font-semibold text-white"
                @click="attemptRefund"
              >
                {{ opsLoading ? 'در حال اجرا...' : 'اجرای استرداد' }}
              </button>
            </div>
          </div>

          <h4 class="mt-5 mb-2 text-xs font-bold text-slate-600">تاریخچه اقدامات</h4>
          <p v-if="!opsDetail.actions.length" class="text-xs text-slate-400">اقدامی ثبت نشده است.</p>
          <div v-else class="space-y-1.5 text-xs">
            <div
              v-for="act in opsDetail.actions"
              :key="act.id"
              class="rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
            >
              <div class="flex justify-between font-medium">
                <span>{{ act.actionType }}</span>
                <span class="text-slate-400">{{ formatFaDate(act.createdAt) }}</span>
              </div>
              <div v-if="act.note" class="mt-1 text-slate-500">{{ act.note }}</div>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
