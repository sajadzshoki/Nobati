<script setup lang="ts">
/**
 * نوبت‌های کارمند (`/employee/bookings`) — فیلتر بازه زمانی، جستجو، صفحه‌بندی و تغییر وضعیت.
 */
import type { EmployeeBookingItem, EmployeeBookingScope } from '~/types/employee-workspace'

definePageMeta({ access: 'auth', capability: 'employee' })
useHead({ title: 'نوبت‌های من' })

const services = useServices()
const toast = useAppToast()

const scopeTabs: { value: EmployeeBookingScope; label: string }[] = [
  { value: 'today', label: 'امروز' },
  { value: 'upcoming', label: 'پیش‌رو' },
  { value: 'past', label: 'گذشته' },
  { value: 'all', label: 'همه' }
]

const selectedScope = ref<EmployeeBookingScope>('upcoming')
const searchQuery = ref('')
const items = ref<EmployeeBookingItem[]>([])
const total = ref(0)
const page = ref(1)
const perPage = 20

const loading = ref(true)
const loadingMore = ref(false)
const loadError = ref<string | null>(null)
const busyId = ref<string | null>(null)

async function fetchPage(targetPage = 1, append = false): Promise<void> {
  if (append) loadingMore.value = true
  else loading.value = true
  loadError.value = null

  try {
    const res = await services.employeeWorkspace.listBookings({
      scope: selectedScope.value,
      q: searchQuery.value.trim() || undefined,
      page: targetPage,
      perPage
    })
    page.value = res.meta.page
    total.value = res.meta.total
    items.value = append ? [...items.value, ...res.items] : res.items
  }
  catch (err) {
    loadError.value = toServiceError(err).message || 'نوبت‌ها دریافت نشد.'
  }
  finally {
    loading.value = false
    loadingMore.value = false
  }
}

onMounted(() => {
  void fetchPage(1, false)
})

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(selectedScope, () => {
  void fetchPage(1, false)
})
watch(searchQuery, () => {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => { void fetchPage(1, false) }, 300)
})

const hasMore = computed(() => items.value.length < total.value)

function replaceItem(updated: EmployeeBookingItem): void {
  items.value = items.value.map(item => (item.id === updated.id ? updated : item))
}

async function runAction(
  booking: EmployeeBookingItem,
  action: 'confirm' | 'complete' | 'no-show'
): Promise<void> {
  busyId.value = booking.id
  try {
    let updated: EmployeeBookingItem
    if (action === 'confirm') {
      updated = await services.employeeWorkspace.confirmBooking(booking.id)
      toast.success('نوبت تأیید شد.')
    }
    else if (action === 'complete') {
      updated = await services.employeeWorkspace.completeBooking(booking.id)
      toast.success('نوبت تکمیل‌شده ثبت شد.')
    }
    else {
      updated = await services.employeeWorkspace.markNoShowBooking(booking.id)
      toast.neutral('عدم حضور مشتری ثبت شد.')
    }
    replaceItem(updated)
  }
  catch (err) {
    toast.error(toServiceError(err).message || 'انجام عملیات ممکن نشد.')
  }
  finally {
    busyId.value = null
  }
}
</script>

<template>
  <div class="pb-10">
    <AppPageHeader title="نوبت‌های من" subtitle="نوبت‌های اختصاص‌یافته به شما" />

    <div class="flex gap-2 overflow-x-auto pb-2">
      <button
        v-for="tab in scopeTabs"
        :key="tab.value"
        type="button"
        class="pressable shrink-0 rounded-full border px-3.5 py-1.5 t-body-sm transition-colors"
        :class="
          selectedScope === tab.value
            ? 'border-primary-border bg-primary-soft font-medium text-primary'
            : 'border-line bg-surface text-foreground-secondary hover:border-line-strong'
        "
        @click="selectedScope = tab.value"
      >
        {{ tab.label }}
      </button>
    </div>

    <div class="mt-2.5">
      <input
        v-model="searchQuery"
        type="text"
        placeholder="جستجو در نام مشتری یا خدمت…"
        class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground placeholder:text-foreground-muted focus:border-primary focus:outline-none"
      >
    </div>

    <p v-if="!loading && !loadError" class="t-caption mt-3 px-1 text-foreground-muted">
      {{ toFaDigits(total) }} نوبت
    </p>

    <AppLoadingState v-if="loading" class="mt-4" label="در حال دریافت نوبت‌ها…" :rows="4" />

    <AppErrorState
      v-else-if="loadError"
      class="mt-4"
      title="دریافت نوبت‌ها ممکن نشد"
      :description="loadError"
      retryable
      @retry="fetchPage(1, false)"
    />

    <AppEmptyState
      v-else-if="items.length === 0"
      class="mt-4"
      icon="i-lucide-calendar-x-2"
      title="نوبتی در این بازه پیدا نشد"
      description="بازهٔ زمانی یا جستجو را تغییر دهید تا سایر نوبت‌ها نمایش داده شوند."
    />

    <div v-else class="mt-3 flex flex-col gap-3">
      <article
        v-for="item in items"
        :key="item.id"
        class="rounded-xl border border-line bg-surface p-4"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <h2 class="t-h3 truncate text-foreground-strong">{{ item.customerName }}</h2>
            <p class="t-caption mt-0.5 text-foreground-secondary">
              {{ item.serviceName }} · {{ item.businessName }}
            </p>
          </div>
          <WqStatusBadge :status="item.status" class="shrink-0" />
        </div>

        <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3 text-xs text-foreground-muted">
          <span class="flex items-center gap-1">
            <UIcon name="i-lucide-calendar" class="size-3.5 text-primary" />
            <WqDateTime :value="item.start" mode="full" />
            ·
            <WqDateTime :value="item.start" mode="time" />
          </span>
          <WqPrice :amount="item.price" size="sm" />
        </div>

        <p v-if="item.notes" class="t-caption mt-2 rounded-lg bg-surface-muted px-2.5 py-1.5 text-foreground-secondary">
          یادداشت: {{ item.notes }}
        </p>

        <div
          v-if="item.status === 'pending' || item.status === 'confirmed'"
          class="mt-3 flex flex-wrap gap-2 border-t border-line-subtle pt-3"
        >
          <WqButton
            v-if="item.status === 'pending'"
            size="sm"
            variant="primary"
            icon="i-lucide-check"
            :loading="busyId === item.id"
            :disabled="busyId !== null"
            @click="runAction(item, 'confirm')"
          >
            تأیید نوبت
          </WqButton>
          <WqButton
            v-if="item.status === 'confirmed'"
            size="sm"
            variant="primary"
            icon="i-lucide-check-check"
            :loading="busyId === item.id"
            :disabled="busyId !== null"
            @click="runAction(item, 'complete')"
          >
            تکمیل شد
          </WqButton>
          <WqButton
            v-if="item.status === 'confirmed'"
            size="sm"
            variant="secondary"
            icon="i-lucide-user-x"
            :loading="busyId === item.id"
            :disabled="busyId !== null"
            @click="runAction(item, 'no-show')"
          >
            عدم حضور
          </WqButton>
        </div>
      </article>

      <WqButton
        v-if="hasMore"
        variant="secondary"
        block
        :loading="loadingMore"
        @click="fetchPage(page + 1, true)"
      >
        نمایش نوبت‌های بیشتر
      </WqButton>
    </div>
  </div>
</template>
