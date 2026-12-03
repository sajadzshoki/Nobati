<script setup lang="ts">
import type { AdminPaginated, AdminUserItem, AdminUserStatus } from '~/types/admin'
import type { AdminRole } from '~/types/user'
import type { AdminColumn } from '~/components/admin/AdminDataTable.vue'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'مدیریت کاربران | پنل مدیریت' })

const services = useServices()
const router = useRouter()
const toast = useAppToast()
const { adminRole: currentAdminRole } = useUserMode()
const { state, setPage, setPerPage, applyFilter, resetFilters } = useAdminTableQuery({
  status: '',
  adminRole: '',
  sortBy: 'createdAt',
  sortOrder: 'desc'
})

const data = ref<AdminPaginated<AdminUserItem> | null>(null)
const loading = ref(true)

const grantModal = reactive({
  open: false,
  phone: '',
  adminRole: 'super_admin' as AdminRole,
  firstName: '',
  lastName: '',
  saving: false
})

async function submitGrantAdmin() {
  const normalized = normalizeDigits(grantModal.phone).replace(/\s/g, '')
  if (!isValidIranianMobile(normalized)) {
    toast.error('شماره موبایل معتبر وارد کنید (مثال: ۰۹۱۲۰۰۰۰۰۰۰).')
    return
  }
  grantModal.saving = true
  try {
    await services.admin.grantAdminByPhone({
      phone: normalized,
      adminRole: grantModal.adminRole,
      firstName: grantModal.firstName.trim() || undefined,
      lastName: grantModal.lastName.trim() || undefined
    })
    toast.success(`دسترسی مدیریتی برای ${normalized} ثبت شد.`)
    grantModal.open = false
    grantModal.phone = ''
    grantModal.firstName = ''
    grantModal.lastName = ''
    await fetchUsers()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در ثبت دسترسی ادمین')
  } finally {
    grantModal.saving = false
  }
}

const columns: AdminColumn[] = [
  { key: 'registrationSeq', label: 'شماره عضویت', sortable: true },
  { key: 'fullName', label: 'نام و نام خانوادگی' },
  { key: 'phone', label: 'موبایل', sortable: true },
  { key: 'status', label: 'وضعیت' },
  { key: 'adminRole', label: 'نقش مدیریت' },
  { key: 'createdAt', label: 'تاریخ عضویت', sortable: true },
  { key: 'actions', label: 'عملیات', align: 'end' }
]

const STATUS_LABELS: Record<AdminUserStatus, { label: string; cls: string }> = {
  active: { label: 'فعال', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' },
  inactive: { label: 'غیرفعال', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  suspended: { label: 'تعلیق‌شده', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' }
}

async function fetchUsers() {
  loading.value = true
  try {
    data.value = await services.admin.listUsers({
      page: state.page,
      perPage: state.perPage,
      q: state.q || undefined,
      status: (state.status || undefined) as AdminUserStatus | undefined,
      adminRole: (state.adminRole || undefined) as AdminRole | 'none' | undefined,
      sortBy: state.sortBy as 'createdAt' | 'registrationSeq' | 'phone',
      sortOrder: state.sortOrder as 'asc' | 'desc'
    })
  } finally {
    loading.value = false
  }
}

function handleSort(key: string) {
  if (state.sortBy === key) {
    state.sortOrder = state.sortOrder === 'asc' ? 'desc' : 'asc'
  } else {
    state.sortBy = key
    state.sortOrder = 'desc'
  }
  applyFilter()
}

watch(
  () => [state.page, state.perPage, state.q, state.status, state.adminRole, state.sortBy, state.sortOrder],
  () => {
    void fetchUsers()
  },
  { immediate: true }
)
</script>

<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold">مدیریت کاربران</h1>
        <p class="mt-0.5 text-xs text-slate-500">جستجو، مشاهده پروفایل، تغییر وضعیت و مدیریت نقش‌های مدیریتی</p>
      </div>
      <button
        v-if="currentAdminRole === 'super_admin'"
        type="button"
        class="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-teal-700"
        @click="grantModal.open = true"
      >
        <Icon name="i-lucide-shield-plus" class="size-4" />
        <span>افزودن / تغییر شماره ادمین</span>
      </button>
    </div>

    <AdminFilterBar
      v-model="state.q"
      placeholder="جستجو با نام، موبایل یا ایمیل..."
      :has-active-filters="Boolean(state.status || state.adminRole)"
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
        <option value="suspended">تعلیق‌شده</option>
      </select>

      <select
        v-model="state.adminRole"
        class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
        @change="applyFilter"
      >
        <option value="">همه نقش‌ها</option>
        <option value="none">کاربر عادی</option>
        <option value="super_admin">مدیر کل</option>
        <option value="ops_support">پشتیبانی</option>
        <option value="finance_ops">مالی</option>
        <option value="moderator">ناظر</option>
      </select>
    </AdminFilterBar>

    <AdminDataTable
      :columns="columns"
      :rows="data?.items ?? []"
      :meta="data?.meta"
      :loading="loading"
      :sort-by="state.sortBy"
      :sort-order="(state.sortOrder as 'asc' | 'desc')"
      @update:page="setPage"
      @update:per-page="setPerPage"
      @sort="handleSort"
      @row-click="(row) => router.push(`/admin/users/${row.id}`)"
    >
      <template #cell-registrationSeq="{ value }">
        <span class="font-mono text-xs text-slate-500">#{{ toFaDigits(value ?? 0) }}</span>
      </template>
      <template #cell-fullName="{ row }">
        <div class="font-medium text-slate-900 dark:text-white">{{ row.fullName || 'بدون نام' }}</div>
        <div v-if="row.email" class="text-xs text-slate-400">{{ row.email }}</div>
      </template>
      <template #cell-phone="{ value }">
        <span class="font-mono text-xs" dir="ltr">{{ value }}</span>
      </template>
      <template #cell-status="{ value }">
        <span
          :class="['rounded-full px-2.5 py-0.5 text-xs font-medium', STATUS_LABELS[value as AdminUserStatus]?.cls]"
        >
          {{ STATUS_LABELS[value as AdminUserStatus]?.label ?? value }}
        </span>
      </template>
      <template #cell-adminRole="{ value }">
        <span v-if="value" class="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
          {{ value }}
        </span>
        <span v-else class="text-xs text-slate-400">—</span>
      </template>
      <template #cell-createdAt="{ value }">
        <span class="text-xs text-slate-500">{{ formatFaDate(value) }}</span>
      </template>
      <template #cell-actions="{ row }">
        <NuxtLink
          :to="`/admin/users/${row.id}`"
          class="inline-flex items-center rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
          @click.stop
        >
          جزئیات
        </NuxtLink>
      </template>
    </AdminDataTable>

    <!-- افزودن یا تغییر نقش مدیر سیستم بر اساس شماره موبایل -->
    <div
      v-if="grantModal.open"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      @click.self="grantModal.open = false"
    >
      <form
        class="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
        @submit.prevent="submitGrantAdmin"
      >
        <div class="flex items-center justify-between">
          <h2 class="text-base font-bold">افزودن / تغییر شماره ادمین</h2>
          <button
            type="button"
            class="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            @click="grantModal.open = false"
          >
            <Icon name="i-lucide-x" class="size-4" />
          </button>
        </div>
        <p class="text-xs text-slate-500">
          اگر شماره قبلاً ثبت نشده باشد، حساب کاربری جدید با دسترسی مدیر ساخته می‌شود.
        </p>

        <div class="space-y-3">
          <div>
            <label class="mb-1 block text-xs font-medium">شماره موبایل *</label>
            <input
              v-model="grantModal.phone"
              type="tel"
              dir="ltr"
              placeholder="09120000000"
              required
              class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
          </div>
          <div>
            <label class="mb-1 block text-xs font-medium">نقش مدیریتی *</label>
            <select
              v-model="grantModal.adminRole"
              class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="super_admin">مدیر کل (super_admin)</option>
              <option value="ops_support">پشتیبانی و عملیات (ops_support)</option>
              <option value="finance_ops">عملیات مالی (finance_ops)</option>
              <option value="moderator">ناظر محتوا (moderator)</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="mb-1 block text-xs font-medium">نام (اختیاری)</label>
              <input
                v-model="grantModal.firstName"
                type="text"
                class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
            </div>
            <div>
              <label class="mb-1 block text-xs font-medium">نام خانوادگی (اختیاری)</label>
              <input
                v-model="grantModal.lastName"
                type="text"
                class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-2">
          <button
            type="button"
            class="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-medium dark:border-slate-700"
            @click="grantModal.open = false"
          >
            انصراف
          </button>
          <button
            type="submit"
            :disabled="grantModal.saving"
            class="rounded-xl bg-teal-600 px-4 py-2 text-xs font-medium text-white hover:bg-teal-700 disabled:opacity-50"
          >
            {{ grantModal.saving ? 'در حال ثبت...' : 'ذخیره دسترسی' }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>
