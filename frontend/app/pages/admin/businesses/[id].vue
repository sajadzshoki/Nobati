<script setup lang="ts">
import type {
  AdminAuditItem,
  AdminBusinessDetail,
  AdminBusinessScheduleView,
  AdminEmployeeItem,
  AdminPaginated,
  AdminServiceItem
} from '~/types/admin'
import type { BusinessPaymentMode, BusinessStatus } from '~/types/business'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'جزئیات کسب‌وکار | پنل مدیریت' })

const route = useRoute()
const router = useRouter()
const services = useServices()
const toast = useAppToast()

const businessId = computed(() => String(route.params.id))
const detail = ref<AdminBusinessDetail | null>(null)
const loading = ref(true)
const saving = ref(false)
const activeTab = ref<'employees' | 'services' | 'schedules' | 'bookings' | 'activity'>('employees')

const employees = ref<AdminPaginated<AdminEmployeeItem> | null>(null)
const bizServices = ref<AdminPaginated<AdminServiceItem> | null>(null)
const schedules = ref<AdminBusinessScheduleView | null>(null)
const bookings = ref<AdminPaginated<Record<string, unknown>> | null>(null)
const activity = ref<AdminPaginated<AdminAuditItem> | null>(null)

const form = reactive({
  name: '',
  city: '',
  district: '',
  phone: '',
  description: '',
  concurrentCapacity: 1,
  paymentMode: 'at_venue' as BusinessPaymentMode,
  isVerified: false,
  isFeatured: false
})

const confirmModal = reactive({
  open: false,
  kind: 'status' as 'status' | 'delete',
  nextStatus: 'active' as BusinessStatus,
  note: '',
  loading: false
})

async function load() {
  loading.value = true
  try {
    const b = await services.admin.getBusiness(businessId.value)
    detail.value = b
    form.name = b.name
    form.city = b.address.city
    form.district = b.address.district
    form.phone = b.phone ?? ''
    form.description = b.description
    form.concurrentCapacity = b.concurrentCapacity
    form.paymentMode = b.paymentMode
    form.isVerified = b.isVerified
    form.isFeatured = Boolean(b.isFeatured)

    const [emps, svcs, sched, bks, act] = await Promise.all([
      services.admin.listBusinessEmployees(businessId.value, { perPage: 50 }),
      services.admin.listBusinessServices(businessId.value, { perPage: 50 }),
      services.admin.getBusinessSchedules(businessId.value),
      services.admin.listBusinessBookings(businessId.value, { perPage: 25 }),
      services.admin.listBusinessActivity(businessId.value, { perPage: 25 })
    ])
    employees.value = emps
    bizServices.value = svcs
    schedules.value = sched
    bookings.value = bks
    activity.value = act
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'کسب‌وکار پیدا نشد.')
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  try {
    await services.admin.updateBusiness(businessId.value, {
      name: form.name,
      city: form.city,
      district: form.district,
      phone: form.phone || null,
      description: form.description,
      concurrentCapacity: Number(form.concurrentCapacity),
      paymentMode: form.paymentMode,
      isVerified: form.isVerified,
      isFeatured: form.isFeatured
    })
    toast.success('تغییرات کسب‌وکار ذخیره شد.')
    await load()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در ذخیره تغییرات')
  } finally {
    saving.value = false
  }
}

async function confirmAction() {
  confirmModal.loading = true
  try {
    if (confirmModal.kind === 'delete') {
      await services.admin.deleteBusiness(businessId.value)
      toast.success('کسب‌وکار حذف نرم شد.')
      await router.push('/admin/businesses')
    } else {
      await services.admin.setBusinessStatus(businessId.value, confirmModal.nextStatus, confirmModal.note || undefined)
      toast.success('وضعیت کسب‌وکار تغییر کرد.')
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
        <NuxtLink to="/admin/businesses" class="rounded-xl border border-slate-200 p-2 text-slate-600 dark:border-slate-700 dark:text-slate-300">
          <Icon name="i-lucide-arrow-right" class="size-4" />
        </NuxtLink>
        <div>
          <h1 class="text-xl font-bold">{{ detail?.name || 'جزئیات کسب‌وکار' }}</h1>
          <p v-if="detail" class="text-xs text-slate-500">{{ detail.slug }} · {{ detail.status }}</p>
        </div>
      </div>

      <div v-if="detail" class="flex flex-wrap gap-2">
        <button
          v-if="detail.status !== 'active'"
          type="button"
          class="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
          @click="confirmModal = { open: true, kind: 'status', nextStatus: 'active', note: '', loading: false }"
        >
          تایید و فعال‌سازی
        </button>
        <button
          v-if="detail.status !== 'suspended'"
          type="button"
          class="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white"
          @click="confirmModal = { open: true, kind: 'status', nextStatus: 'suspended', note: '', loading: false }"
        >
          تعلیق
        </button>
        <button
          type="button"
          class="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
          @click="confirmModal = { open: true, kind: 'delete', nextStatus: 'suspended', note: '', loading: false }"
        >
          حذف نرم
        </button>
      </div>
    </div>

    <div v-if="loading" class="p-8 text-center text-sm text-slate-400">در حال بارگذاری...</div>

    <template v-else-if="detail">
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div class="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div class="text-xs text-slate-500">پرسنل</div>
          <div class="mt-1 text-lg font-bold">{{ toFaDigits(detail.stats.employeeCount) }}</div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div class="text-xs text-slate-500">سرویس‌ها</div>
          <div class="mt-1 text-lg font-bold">{{ toFaDigits(detail.stats.serviceCount) }}</div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div class="text-xs text-slate-500">کل نوبت‌ها</div>
          <div class="mt-1 text-lg font-bold">{{ toFaDigits(detail.stats.bookingCount) }}</div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
          <div class="text-xs text-slate-500">نوبت‌های زنده</div>
          <div class="mt-1 text-lg font-bold">{{ toFaDigits(detail.stats.liveBookingCount) }}</div>
        </div>
      </div>

      <!-- Edit Form -->
      <form
        class="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900"
        @submit.prevent="save"
      >
        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">نام</label>
          <input v-model="form.name" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">تلفن</label>
          <input v-model="form.phone" type="text" dir="ltr" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">شهر</label>
          <input v-model="form.city" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">محله</label>
          <input v-model="form.district" type="text" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">ظرفیت هم‌زمان</label>
          <input v-model.number="form.concurrentCapacity" type="number" min="1" max="50" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" >
        </div>
        <div>
          <label class="mb-1 block text-xs font-medium text-slate-600">شیوه پرداخت</label>
          <select v-model="form.paymentMode" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
            <option value="at_venue">پرداخت در محل</option>
            <option value="online_zarinpal">پرداخت آنلاین زرین‌پال</option>
            <option value="customer_choice">انتخاب مشتری</option>
          </select>
        </div>
        <div class="sm:col-span-2">
          <label class="mb-1 block text-xs font-medium text-slate-600">توضیحات</label>
          <textarea v-model="form.description" rows="2" class="w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-sm dark:border-slate-700 dark:bg-slate-800" />
        </div>
        <div class="flex flex-wrap gap-4 sm:col-span-2">
          <label class="flex items-center gap-2 text-xs">
            <input v-model="form.isVerified" type="checkbox" >
            <span>نشان تاییدشده (Verified)</span>
          </label>
          <label class="flex items-center gap-2 text-xs">
            <input v-model="form.isFeatured" type="checkbox" >
            <span>ویژه (Featured)</span>
          </label>
        </div>
        <div class="flex justify-end sm:col-span-2">
          <button type="submit" :disabled="saving" class="rounded-xl bg-teal-600 px-5 py-2 text-xs font-semibold text-white">
            {{ saving ? 'در حال ذخیره...' : 'ذخیره تغییرات' }}
          </button>
        </div>
      </form>

      <!-- Tabs -->
      <div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div class="mb-4 flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
          <button
            v-for="tab in ([
              { key: 'employees', label: 'پرسنل' },
              { key: 'services', label: 'سرویس‌ها' },
              { key: 'schedules', label: 'برنامه کاری' },
              { key: 'bookings', label: 'نوبت‌ها' },
              { key: 'activity', label: 'ممیزی' }
            ] as const)"
            :key="tab.key"
            type="button"
            :class="[
              'rounded-xl px-3 py-1.5 text-xs font-semibold transition',
              activeTab === tab.key ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            ]"
            @click="activeTab = tab.key"
          >
            {{ tab.label }}
          </button>
        </div>

        <div v-if="activeTab === 'employees'" class="space-y-2 text-xs">
          <p v-if="!employees?.items.length" class="py-4 text-center text-slate-400">پرسنلی ثبت نشده است.</p>
          <NuxtLink
            v-for="emp in employees?.items"
            :key="emp.id"
            :to="`/admin/employees/${emp.id}`"
            class="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 hover:bg-slate-50 dark:border-slate-800"
          >
            <span class="font-medium">{{ emp.displayName }} <span class="text-slate-400">({{ emp.title || '—' }})</span></span>
            <span>{{ emp.status }}</span>
          </NuxtLink>
        </div>

        <div v-else-if="activeTab === 'services'" class="space-y-2 text-xs">
          <p v-if="!bizServices?.items.length" class="py-4 text-center text-slate-400">سرویسی ثبت نشده است.</p>
          <div
            v-for="svc in bizServices?.items"
            :key="svc.id"
            class="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
          >
            <span class="font-medium">{{ svc.name }} ({{ toFaDigits(svc.durationMinutes) }} دقیقه)</span>
            <span>{{ formatToman(svc.price) }} · {{ svc.status }}</span>
          </div>
        </div>

        <div v-else-if="activeTab === 'schedules'" class="space-y-2 text-xs">
          <div v-if="schedules" class="space-y-2">
            <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
              <div class="font-semibold">ساعات کاری پیش‌فرض کسب‌وکار</div>
              <div class="mt-1 text-slate-500">{{ schedules.businessSummary.headline }}</div>
            </div>
            <div
              v-for="es in schedules.employees"
              :key="es.employeeId"
              class="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
            >
              <span>{{ es.displayName }}</span>
              <span class="text-slate-500">{{ es.source === 'custom' ? 'برنامه اختصاصی' : 'پیش‌فرض کسب‌وکار' }} — {{ es.summary.headline }}</span>
            </div>
          </div>
        </div>

        <div v-else-if="activeTab === 'bookings'" class="space-y-2 text-xs">
          <p v-if="!bookings?.items.length" class="py-4 text-center text-slate-400">نوبتی ثبت نشده است.</p>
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
          <p v-if="!activity?.items.length" class="py-4 text-center text-slate-400">گزارش ممیزی ثبت نشده است.</p>
          <div
            v-for="a in activity?.items"
            :key="a.id"
            class="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 dark:border-slate-800"
          >
            <span class="font-mono font-semibold">{{ a.action }}</span>
            <span class="text-slate-400">{{ formatFaDate(a.createdAt) }}</span>
          </div>
        </div>
      </div>
    </template>

    <AdminConfirmModal
      v-model:open="confirmModal.open"
      v-model:reason="confirmModal.note"
      :title="confirmModal.kind === 'delete' ? 'حذف نرم کسب‌وکار' : 'تغییر وضعیت کسب‌وکار'"
      :description="confirmModal.kind === 'delete' ? 'در صورت داشتن نوبت فعال، عملیات مسدود می‌شود.' : 'تغییر وضعیت در گزارش ممیزی ثبت خواهد شد.'"
      :tone="confirmModal.kind === 'delete' || confirmModal.nextStatus === 'suspended' ? 'danger' : 'primary'"
      :with-reason="confirmModal.kind === 'status'"
      :loading="confirmModal.loading"
      @confirm="confirmAction"
    />
  </div>
</template>
