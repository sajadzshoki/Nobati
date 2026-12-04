<script setup lang="ts">
import type { AdminPaginated, AdminUserActivityItem, AdminUserDetail, AdminUserStatus } from '~/types/admin'
import type { AdminRole } from '~/types/user'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'جزئیات کاربر | پنل مدیریت' })

const route = useRoute()
const router = useRouter()
const services = useServices()
const toast = useAppToast()
const { user: currentAdmin } = useAuth()
const { adminRole: currentAdminRole } = useUserMode()

const userId = computed(() => String(route.params.id))
const detail = ref<AdminUserDetail | null>(null)
const loading = ref(true)
const saving = ref(false)
const activeTab = ref<'activity' | 'bookings' | 'payments'>('activity')

const activity = ref<AdminPaginated<AdminUserActivityItem> | null>(null)
const bookings = ref<AdminPaginated<Record<string, unknown>> | null>(null)
const payments = ref<AdminPaginated<Record<string, unknown>> | null>(null)

const form = reactive({
  firstName: '',
  lastName: '',
  email: '',
  marketingOptIn: false,
  adminRole: '' as AdminRole | ''
})

const confirmModal = reactive({
  open: false,
  kind: 'status' as 'status' | 'delete',
  nextStatus: 'suspended' as AdminUserStatus,
  reason: '',
  loading: false
})

async function load() {
  loading.value = true
  try {
    const d = await services.admin.getUser(userId.value)
    detail.value = d
    form.firstName = d.firstName
    form.lastName = d.lastName
    form.email = d.email ?? ''
    form.marketingOptIn = d.marketingOptIn
    form.adminRole = d.adminRole ?? ''
    const [act, bks, pays] = await Promise.all([
      services.admin.listUserActivity(userId.value, { page: 1, perPage: 20 }),
      services.admin.listUserBookings(userId.value, { page: 1, perPage: 20 }),
      services.admin.listUserPayments(userId.value, { page: 1, perPage: 20 })
    ])
    activity.value = act
    bookings.value = bks
    payments.value = pays
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'کاربر یافت نشد.')
  } finally {
    loading.value = false
  }
}

async function saveProfile() {
  saving.value = true
  try {
    await services.admin.updateUser(userId.value, {
      firstName: form.firstName,
      lastName: form.lastName,
      email: form.email || null,
      marketingOptIn: form.marketingOptIn,
      adminRole: form.adminRole || null
    })
    toast.success('اطلاعات کاربر ذخیره شد.')
    await load()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در بروزرسانی کاربر')
  } finally {
    saving.value = false
  }
}

function askStatus(status: AdminUserStatus) {
  confirmModal.kind = 'status'
  confirmModal.nextStatus = status
  confirmModal.reason = ''
  confirmModal.open = true
}

function askDelete() {
  confirmModal.kind = 'delete'
  confirmModal.reason = ''
  confirmModal.open = true
}

async function confirmAction() {
  confirmModal.loading = true
  try {
    if (confirmModal.kind === 'delete') {
      await services.admin.deleteUser(userId.value)
      toast.success('کاربر حذف نرم شد.')
      await router.push('/admin/users')
    } else {
      await services.admin.setUserStatus(userId.value, confirmModal.nextStatus, confirmModal.reason || undefined)
      toast.success('وضعیت کاربر تغییر کرد.')
      confirmModal.open = false
      await load()
    }
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'عملیات ناموفق بود.')
  } finally {
    confirmModal.loading = false
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2">
        <NuxtLink to="/admin/users" class="rounded-xl border border-slate-200 p-2 text-slate-600 dark:border-slate-700 dark:text-slate-300">
          <Icon name="i-lucide-arrow-right" class="size-4" />
        </NuxtLink>
        <div>
          <h1 class="text-xl font-bold">{{ detail?.fullName || 'جزئیات کاربر' }}</h1>
          <p v-if="detail" class="text-xs text-slate-500">
            شماره عضویت #{{ toFaDigits(detail.registrationSeq) }} · {{ detail.phone }}
          </p>
        </div>
      </div>

      <div v-if="detail" class="flex flex-wrap items-center gap-2">
        <button
          v-if="detail.status !== 'active'"
          type="button"
          class="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
          @click="askStatus('active')"
        >
          فعال‌سازی
        </button>
        <button
          v-if="detail.status !== 'suspended'"
          type="button"
          class="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white"
          @click="askStatus('suspended')"
        >
          تعلیق حساب
        </button>
        <button
          type="button"
          class="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
          @click="askDelete"
        >
          حذف نرم
        </button>
      </div>
    </div>

    <div v-if="loading" class="p-8 text-center text-sm text-slate-400">در حال بارگذاری...</div>

    <template v-else-if="detail">
      <!-- Stats -->
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div class="text-xs text-slate-500">نوبت‌ها</div>
          <div class="mt-1 text-lg font-bold">{{ toFaDigits(detail.stats.bookingCount) }}</div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div class="text-xs text-slate-500">پرداخت‌ها</div>
          <div class="mt-1 text-lg font-bold">{{ toFaDigits(detail.stats.paymentCount) }}</div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div class="text-xs text-slate-500">کسب‌وکارهای تحت مالکیت</div>
          <div class="mt-1 text-lg font-bold">{{ toFaDigits(detail.stats.ownedBusinessCount) }}</div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div class="text-xs text-slate-500">پروفایل پرسنل</div>
          <div class="mt-1 text-lg font-bold">{{ toFaDigits(detail.stats.employeeProfileCount) }}</div>
        </div>
      </div>

      <!-- Edit Form -->
      <form
        class="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900"
        @submit.prevent="saveProfile"
      >
        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">نام</label>
          <input v-model="form.firstName" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">نام خانوادگی</label>
          <input v-model="form.lastName" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">ایمیل</label>
          <input v-model="form.email" type="email" dir="ltr" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">نقش مدیریت سیستم</label>
          <select
            v-model="form.adminRole"
            :disabled="currentAdminRole !== 'super_admin' || currentAdmin?.id === detail.id"
            class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">کاربر عادی (بدون نقش)</option>
            <option value="super_admin">super_admin (مدیر کل)</option>
            <option value="ops_support">ops_support (پشتیبانی)</option>
            <option value="finance_ops">finance_ops (مالی)</option>
            <option value="moderator">moderator (ناظر)</option>
          </select>
        </div>

        <label class="flex items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2 dark:text-slate-300">
          <input v-model="form.marketingOptIn" type="checkbox" class="rounded" >
          <span>موافقت با دریافت پیام‌های بازاریابی</span>
        </label>

        <div class="flex justify-end sm:col-span-2">
          <button
            type="submit"
            :disabled="saving"
            class="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            {{ saving ? 'در حال ذخیره...' : 'ذخیره تغییرات' }}
          </button>
        </div>
      </form>

      <!-- Tabs: Activity / Bookings / Payments -->
      <div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div class="mb-4 flex gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          <button
            v-for="tab in ([
              { key: 'activity', label: 'رویدادهای فعالیت' },
              { key: 'bookings', label: 'تاریخچه نوبت‌ها' },
              { key: 'payments', label: 'تراکنش‌ها' }
            ] as const)"
            :key="tab.key"
            type="button"
            :class="[
              'rounded-xl px-3 py-1.5 text-xs font-semibold transition',
              activeTab === tab.key
                ? 'bg-teal-600 text-white'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            ]"
            @click="activeTab = tab.key"
          >
            {{ tab.label }}
          </button>
        </div>

        <div v-if="activeTab === 'activity'" class="space-y-2 text-xs">
          <p v-if="!activity?.items.length" class="py-4 text-center text-slate-400">رویدادی ثبت نشده است.</p>
          <div
            v-for="item in activity?.items"
            :key="item.id"
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
          >
            <div>
              <span class="font-mono font-semibold text-teal-700 dark:text-teal-300">{{ item.eventType }}</span>
              <span v-if="item.entityType" class="mr-2 text-slate-500">{{ item.entityType }}: {{ item.entityId }}</span>
            </div>
            <span class="text-slate-400">{{ formatFaDate(item.createdAt) }}</span>
          </div>
        </div>

        <div v-else-if="activeTab === 'bookings'" class="space-y-2 text-xs">
          <p v-if="!bookings?.items.length" class="py-4 text-center text-slate-400">نوبتی یافت نشد.</p>
          <div
            v-for="bk in bookings?.items"
            :key="String(bk.id)"
            class="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
          >
            <span>{{ bk.serviceName }} · {{ bk.status }}</span>
            <span class="text-slate-400">{{ formatFaDate(String(bk.start)) }}</span>
          </div>
        </div>

        <div v-else class="space-y-2 text-xs">
          <p v-if="!payments?.items.length" class="py-4 text-center text-slate-400">پرداختی یافت نشد.</p>
          <div
            v-for="p in payments?.items"
            :key="String(p.id)"
            class="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
          >
            <span>{{ formatToman(Number(p.amount ?? 0)) }} · {{ p.status }}</span>
            <span class="text-slate-400">{{ formatFaDate(String(p.createdAt)) }}</span>
          </div>
        </div>
      </div>
    </template>

    <AdminConfirmModal
      v-model:open="confirmModal.open"
      v-model:reason="confirmModal.reason"
      :title="confirmModal.kind === 'delete' ? 'حذف نرم کاربر' : 'تغییر وضعیت کاربر'"
      :description="confirmModal.kind === 'delete' ? 'حساب کاربر غیرفعال و اطلاعات هویتی آن ناشناس‌سازی می‌شود.' : 'این تغییر در گزارش ممیزی ثبت خواهد شد.'"
      :tone="confirmModal.kind === 'delete' || confirmModal.nextStatus === 'suspended' ? 'danger' : 'primary'"
      :with-reason="confirmModal.kind === 'status'"
      :loading="confirmModal.loading"
      @confirm="confirmAction"
    />
  </div>
</template>
