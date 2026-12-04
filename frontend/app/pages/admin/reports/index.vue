<script setup lang="ts">
import type { AdminReportsSummary } from '~/types/admin'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'گزارش‌ها و خروجی CSV | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()

const summary = ref<AdminReportsSummary | null>(null)
const loading = ref(true)
const exporting = ref<'bookings' | 'payments' | null>(null)

async function load() {
  loading.value = true
  try {
    summary.value = await services.admin.getReportsSummary()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در دریافت گزارش‌ها')
  } finally {
    loading.value = false
  }
}

async function downloadCsv(dataset: 'bookings' | 'payments') {
  exporting.value = dataset
  try {
    const csv = await services.admin.exportReportsCsv(dataset)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `nobati-${dataset}-${new Date().toISOString().slice(0, 10)}.csv`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    toast.success('فایل CSV آماده و دانلود شد.')
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در خروجی گرفتن')
  } finally {
    exporting.value = null
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold text-slate-900 dark:text-white">گزارش‌های مدیریتی و خروجی CSV</h1>
        <p class="mt-0.5 text-xs text-slate-500">
          شاخص‌های عملیاتی پلتفرم و خروجی امن اکسل (با خنثی‌سازی تزریق فرمول CSV)
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-700 disabled:opacity-50"
          :disabled="exporting !== null"
          @click="downloadCsv('bookings')"
        >
          <Icon name="i-lucide-download" class="size-4" />
          <span>{{ exporting === 'bookings' ? 'در حال آماده‌سازی…' : 'خروجی CSV نوبت‌ها' }}</span>
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          :disabled="exporting !== null"
          @click="downloadCsv('payments')"
        >
          <Icon name="i-lucide-download" class="size-4" />
          <span>{{ exporting === 'payments' ? 'در حال آماده‌سازی…' : 'خروجی CSV پرداخت‌ها' }}</span>
        </button>
      </div>
    </div>

    <AppLoadingState v-if="loading" :rows="4" label="در حال محاسبه شاخص‌ها…" />

    <section v-else-if="summary" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <p class="text-xs text-slate-500">کاربران فعال</p>
        <p class="mt-1 text-2xl font-bold tabular-nums">{{ toFaDigits(summary.usersCount) }}</p>
      </div>
      <div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <p class="text-xs text-slate-500">کسب‌وکارهای فعال</p>
        <p class="mt-1 text-2xl font-bold tabular-nums">{{ toFaDigits(summary.activeBusinessesCount) }}</p>
      </div>
      <div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <p class="text-xs text-slate-500">درآمد تاییدشده (تومان)</p>
        <p class="mt-1 text-2xl font-bold tabular-nums text-teal-600">
          {{ toFaDigits(summary.verifiedRevenueToman.toLocaleString('en-US')) }}
        </p>
      </div>
      <div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <p class="text-xs text-slate-500">کل نوبت‌ها / تاییدشده / لغوشده</p>
        <p class="mt-1 text-lg font-bold tabular-nums">
          {{ toFaDigits(summary.totalBookingsCount) }} /
          <span class="text-emerald-600">{{ toFaDigits(summary.confirmedBookingsCount) }}</span> /
          <span class="text-rose-600">{{ toFaDigits(summary.cancelledBookingsCount) }}</span>
        </p>
      </div>
      <div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <p class="text-xs text-slate-500">کدهای تخفیف استفاده‌شده / کمپین فعال</p>
        <p class="mt-1 text-lg font-bold tabular-nums">
          {{ toFaDigits(summary.discountsRedeemedCount) }} / {{ toFaDigits(summary.activeCampaignsCount) }}
        </p>
      </div>
      <div class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <p class="text-xs text-slate-500">تیکت‌های پشتیبانی باز</p>
        <p class="mt-1 text-2xl font-bold tabular-nums">{{ toFaDigits(summary.openSupportTicketsCount) }}</p>
      </div>
    </section>
  </div>
</template>
