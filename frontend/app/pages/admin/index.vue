<script setup lang="ts">
import type { AdminOverview } from '~/types/admin'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'داشبورد مدیریت | نوبتی' })

const services = useServices()
const toast = useAppToast()

const overview = ref<AdminOverview | null>(null)
const loading = ref(true)
const error = ref<string | null>(null)

async function load() {
  loading.value = true
  error.value = null
  try {
    overview.value = await services.admin.getOverview()
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : 'خطا در دریافت اطلاعات داشبورد'
  } finally {
    loading.value = false
  }
}

async function quickApproveBusiness(id: string) {
  try {
    await services.admin.setBusinessStatus(id, 'active', 'تایید سریع از داشبورد')
    toast.success('کسب‌وکار تایید و فعال شد.')
    await load()
  } catch (e: unknown) {
    toast.error(e instanceof Error ? e.message : 'خطا در تایید کسب‌وکار')
  }
}

onMounted(() => {
  void load()
})

const kpiCards = computed(() => {
  const k = overview.value?.kpis
  if (!k) return []
  return [
    { label: 'کل کاربران', value: k.usersTotal, sub: `${toFaDigits(k.usersActive)} فعال`, to: '/admin/users', icon: 'i-lucide-users' },
    { label: 'کسب‌وکارها', value: k.businessesTotal, sub: `${toFaDigits(k.businessesPending)} در انتظار تایید`, to: '/admin/businesses', icon: 'i-lucide-store' },
    { label: 'پرسنل ثبت‌شده', value: k.employeesTotal, sub: 'در سراسر پلتفرم', to: '/admin/employees', icon: 'i-lucide-user-check' },
    { label: 'نوبت‌ها', value: k.bookingsTotal, sub: `${toFaDigits(k.bookingsPending)} در انتظار`, to: '/admin/bookings', icon: 'i-lucide-calendar-clock' },
    { label: 'پرداخت‌های موفق', value: k.paymentsPaid, sub: `${toFaDigits(k.paymentsNeedsRefund)} نیازمند استرداد`, to: '/admin/payments', icon: 'i-lucide-credit-card' }
  ]
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold text-slate-900 dark:text-white">نمای کلی پلتفرم</h1>
        <p class="mt-0.5 text-xs text-slate-500">خلاصهٔ وضعیت کاربران، کسب‌وکارها، نوبت‌ها و صف عملیات</p>
      </div>
      <button
        type="button"
        class="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        @click="load"
      >
        بروزرسانی
      </button>
    </div>

    <div v-if="loading" class="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900">
      در حال بارگذاری...
    </div>

    <div v-else-if="error" class="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
      {{ error }}
    </div>

    <template v-else-if="overview">
      <!-- KPI Cards -->
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <NuxtLink
          v-for="card in kpiCards"
          :key="card.label"
          :to="card.to"
          class="rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-teal-400 dark:border-slate-800 dark:bg-slate-900"
        >
          <div class="flex items-center justify-between text-slate-500">
            <span class="text-xs font-medium">{{ card.label }}</span>
            <Icon :name="card.icon" class="size-4 text-teal-600" />
          </div>
          <div class="mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {{ toFaDigits(card.value) }}
          </div>
          <div class="mt-1 text-xs text-slate-500">{{ card.sub }}</div>
        </NuxtLink>
      </div>

      <!-- Queues -->
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <!-- Pending Businesses -->
        <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="text-sm font-bold">صف تایید کسب‌وکارها</h2>
            <NuxtLink to="/admin/businesses?status=pending_review" class="text-xs font-medium text-teal-600">
              مشاهده همه
            </NuxtLink>
          </div>
          <p v-if="overview.pendingBusinesses.length === 0" class="py-6 text-center text-xs text-slate-400">
            کسب‌وکار در انتظار تایید وجود ندارد.
          </p>
          <div v-else class="divide-y divide-slate-100 dark:divide-slate-800">
            <div
              v-for="biz in overview.pendingBusinesses"
              :key="biz.id"
              class="flex items-center justify-between gap-3 py-3"
            >
              <div class="min-w-0">
                <NuxtLink :to="`/admin/businesses/${biz.id}`" class="block truncate text-sm font-semibold hover:text-teal-600">
                  {{ biz.name }}
                </NuxtLink>
                <span class="text-xs text-slate-500">{{ biz.address.city }} · {{ biz.address.district }}</span>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  class="rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                  @click="quickApproveBusiness(biz.id)"
                >
                  تایید
                </button>
                <NuxtLink
                  :to="`/admin/businesses/${biz.id}`"
                  class="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  بررسی
                </NuxtLink>
              </div>
            </div>
          </div>
        </section>

        <!-- Needs Refund Payments -->
        <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="text-sm font-bold">پرداخت‌های نیازمند استرداد</h2>
            <NuxtLink to="/admin/payments?status=needs_refund" class="text-xs font-medium text-teal-600">
              مشاهده همه
            </NuxtLink>
          </div>
          <p v-if="overview.needsRefundPayments.length === 0" class="py-6 text-center text-xs text-slate-400">
            موردی در صف استرداد نیست.
          </p>
          <div v-else class="divide-y divide-slate-100 dark:divide-slate-800">
            <div
              v-for="pay in overview.needsRefundPayments"
              :key="pay.id"
              class="flex items-center justify-between gap-3 py-3"
            >
              <div>
                <div class="text-sm font-semibold">{{ formatToman(pay.amount) }}</div>
                <div class="text-xs text-slate-500">شناسه نوبت: {{ pay.bookingId.slice(0, 8) }}</div>
              </div>
              <NuxtLink
                :to="`/admin/payments?status=needs_refund`"
                class="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
              >
                پیگیری استرداد
              </NuxtLink>
            </div>
          </div>
        </section>
      </div>
    </template>
  </div>
</template>
