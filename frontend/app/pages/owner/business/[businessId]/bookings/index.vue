<script setup lang="ts">
/**
 * مدیریت نوبت‌های کسب‌وکار (`/owner/business/:businessId/bookings`).
 *
 * فیلتر وضعیت، جستجو، تاریخ، صفحه‌بندی، و تغییر وضعیت نوبت‌ها
 * (تأیید، لغو با دلیل اختیاری، تکمیل، غیبت) مستقیماً از طریق سرویس صاحب کسب‌وکار.
 */
import type { BookingStatus } from '~/types/booking'
import type { OwnerBookingItem } from '~/types/owner'

definePageMeta({ access: 'auth', capability: 'business', tabbar: false })

const route = useRoute()
const toast = useAppToast()
const services = useServices()
const { refresh: refreshBusinesses } = useOwnerBusinesses()

const routeBusinessId = computed(() => String(route.params.businessId ?? ''))
const { phase, businessId, boot, business, accessMessage } =
  useOwnerBusinessEntry(routeBusinessId)

useHead(() => ({ title: business.value ? `نوبت‌ها — ${business.value.name}` : 'مدیریت نوبت‌ها' }))

const accessKind = computed(() =>
  phase.value === 'forbidden' || phase.value === 'not_found' ? phase.value : null
)

type StatusTab = BookingStatus | 'all'
const statusTabs: { value: StatusTab; label: string }[] = [
  { value: 'all', label: 'همه' },
  { value: 'pending', label: 'در انتظار تأیید' },
  { value: 'confirmed', label: 'تأییدشده' },
  { value: 'completed', label: 'تکمیل‌شده' },
  { value: 'cancelled', label: 'لغوشده' },
  { value: 'no_show', label: 'عدم حضور' }
]

const selectedStatus = ref<StatusTab>('all')
const searchQuery = ref('')
const selectedDate = ref('')
const items = ref<OwnerBookingItem[]>([])
const total = ref(0)
const page = ref(1)
const perPage = 20

const loading = ref(false)
const loadingMore = ref(false)
const loadError = ref<string | null>(null)
const busyId = ref<string | null>(null)

const cancelModalOpen = ref(false)
const cancelTarget = ref<OwnerBookingItem | null>(null)
const cancelReason = ref('')

async function fetchPage(targetPage = 1, append = false): Promise<void> {
  if (!businessId.value) return
  if (append) loadingMore.value = true
  else loading.value = true
  loadError.value = null

  try {
    const res = await services.owner.listBookings(businessId.value, {
      status: selectedStatus.value,
      date: selectedDate.value || undefined,
      q: searchQuery.value.trim() || undefined,
      page: targetPage,
      perPage
    })
    page.value = res.page
    total.value = res.total
    items.value = append ? [...items.value, ...res.items] : res.items
  }
  catch (err) {
    loadError.value = toServiceError(err).message || 'فهرست نوبت‌ها دریافت نشد.'
  }
  finally {
    loading.value = false
    loadingMore.value = false
  }
}

async function enterAndLoad(): Promise<void> {
  await boot()
  if (phase.value === 'ok') await fetchPage(1, false)
}

onMounted(enterAndLoad)

let searchTimer: ReturnType<typeof setTimeout> | null = null
watch([selectedStatus, selectedDate], () => {
  if (phase.value === 'ok') void fetchPage(1, false)
})
watch(searchQuery, () => {
  if (phase.value !== 'ok') return
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => { void fetchPage(1, false) }, 300)
})

const hasMore = computed(() => items.value.length < total.value)

function replaceItem(updated: OwnerBookingItem): void {
  items.value = items.value.map(item => (item.id === updated.id ? updated : item))
}

async function runBookingAction(
  booking: OwnerBookingItem,
  action: 'confirm' | 'complete' | 'no-show'
): Promise<void> {
  if (!businessId.value) return
  busyId.value = booking.id
  try {
    let updated: OwnerBookingItem
    if (action === 'confirm') {
      updated = await services.owner.confirmBooking(businessId.value, booking.id)
      toast.success('نوبت تأیید شد.')
    }
    else if (action === 'complete') {
      updated = await services.owner.completeBooking(businessId.value, booking.id)
      toast.success('نوبت به‌عنوان تکمیل‌شده ثبت شد.')
    }
    else {
      updated = await services.owner.markNoShowBooking(businessId.value, booking.id)
      toast.neutral('عدم حضور مشتری ثبت شد.')
    }
    replaceItem(updated)
    void refreshBusinesses()
  }
  catch (err) {
    toast.error(toServiceError(err).message || 'انجام عملیات ممکن نشد.')
  }
  finally {
    busyId.value = null
  }
}

function openCancel(booking: OwnerBookingItem): void {
  cancelTarget.value = booking
  cancelReason.value = ''
  cancelModalOpen.value = true
}

async function confirmCancel(): Promise<void> {
  if (!businessId.value || !cancelTarget.value) return
  busyId.value = cancelTarget.value.id
  try {
    const updated = await services.owner.cancelBooking(
      businessId.value,
      cancelTarget.value.id,
      cancelReason.value.trim() || undefined
    )
    replaceItem(updated)
    cancelModalOpen.value = false
    toast.success('نوبت لغو شد.')
    void refreshBusinesses()
  }
  catch (err) {
    toast.error(toServiceError(err).message || 'لغو نوبت ممکن نشد.')
  }
  finally {
    busyId.value = null
  }
}
</script>

<template>
  <div class="pb-10">
    <AppBackHeader
      title="مدیریت نوبت‌ها"
      :subtitle="business?.name ?? undefined"
      :to="businessId ? `/owner/business/${businessId}/manage` : '/owner'"
    />

    <AppLoadingState v-if="phase === 'loading'" label="در حال بررسی دسترسی…" :rows="4" />

    <OwnerAccessState
      v-else-if="accessKind"
      :access="accessKind"
      :message="accessMessage"
    />

    <AppErrorState
      v-else-if="phase === 'error'"
      title="صفحهٔ نوبت‌ها باز نشد"
      :description="accessMessage ?? undefined"
      retryable
      @retry="enterAndLoad"
    />

    <template v-else-if="business">
      <!-- فیلتر وضعیت -->
      <div class="flex gap-2 overflow-x-auto pb-2">
        <button
          v-for="tab in statusTabs"
          :key="tab.value"
          type="button"
          class="pressable shrink-0 rounded-full border px-3.5 py-1.5 t-body-sm transition-colors"
          :class="
            selectedStatus === tab.value
              ? 'border-primary-border bg-primary-soft font-medium text-primary'
              : 'border-line bg-surface text-foreground-secondary hover:border-line-strong'
          "
          @click="selectedStatus = tab.value"
        >
          {{ tab.label }}
        </button>
      </div>

      <!-- جستجو و تاریخ -->
      <div class="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        <input
          v-model="searchQuery"
          type="text"
          placeholder="جستجوی نام مشتری، شماره یا خدمت…"
          class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground placeholder:text-foreground-muted focus:border-primary focus:outline-none"
        >
        <div class="flex items-center gap-2">
          <input
            v-model="selectedDate"
            type="date"
            dir="ltr"
            aria-label="فیلتر تاریخ (میلادی)"
            class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
          >
          <WqIconButton
            v-if="selectedDate"
            icon="i-lucide-x"
            label="حذف فیلتر تاریخ"
            @click="selectedDate = ''"
          />
        </div>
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
        title="نوبتی با این فیلتر پیدا نشد"
        description="فیلتر وضعیت یا تاریخ را تغییر دهید تا بقیهٔ نوبت‌ها نمایش داده شوند."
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
              <p v-if="item.customerPhone" class="t-caption t-num mt-0.5 text-foreground-muted" dir="ltr">
                {{ toFaDigits(item.customerPhone) }}
              </p>
            </div>
            <WqStatusBadge :status="item.status" class="shrink-0" />
          </div>

          <div class="mt-3 flex flex-col gap-1.5 border-t border-line-subtle pt-3 text-sm">
            <div class="flex items-center justify-between gap-2">
              <span class="text-foreground-secondary">{{ item.serviceName }}</span>
              <WqPrice :amount="item.price" size="sm" />
            </div>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-foreground-muted">
              <span class="flex items-center gap-1">
                <UIcon name="i-lucide-calendar" class="size-3.5 text-primary" />
                <WqDateTime :value="item.start" mode="full" />
                ·
                <WqDateTime :value="item.start" mode="time" />
              </span>
              <span v-if="item.employeeName" class="flex items-center gap-1">
                <UIcon name="i-lucide-user-round" class="size-3.5" />
                {{ item.employeeName }}
              </span>
              <span v-else class="text-foreground-muted">بدون پرسنل اختصاصی</span>
            </div>
            <p v-if="item.notes" class="t-caption rounded-lg bg-surface-muted px-2.5 py-1.5 text-foreground-secondary">
              یادداشت: {{ item.notes }}
            </p>
            <p v-if="item.cancelReason" class="t-caption text-error">
              دلیل لغو: {{ item.cancelReason }}
            </p>
          </div>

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
              @click="runBookingAction(item, 'confirm')"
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
              @click="runBookingAction(item, 'complete')"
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
              @click="runBookingAction(item, 'no-show')"
            >
              عدم حضور
            </WqButton>
            <WqButton
              size="sm"
              variant="destructive"
              icon="i-lucide-x"
              :disabled="busyId !== null"
              @click="openCancel(item)"
            >
              لغو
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
    </template>

    <!-- شیت/مودال لغو نوبت -->
    <UModal v-model:open="cancelModalOpen">
      <template #content>
        <div class="p-5">
          <h3 class="t-h3 text-foreground-strong">لغو نوبت {{ cancelTarget?.customerName }}</h3>
          <p class="t-body-sm mt-1 text-foreground-secondary">
            در صورت پرداخت آنلاین، وضعیت پرداخت برای بازگشت وجه ثبت می‌شود.
          </p>
          <textarea
            v-model="cancelReason"
            rows="3"
            maxlength="300"
            placeholder="دلیل لغو (اختیاری)…"
            class="mt-3 w-full rounded-xl border border-line bg-surface px-3 py-2 t-body-sm text-foreground focus:border-primary focus:outline-none"
          />
          <div class="mt-4 flex gap-2">
            <WqButton
              variant="destructive"
              block
              :loading="busyId !== null"
              @click="confirmCancel"
            >
              تأیید لغو نوبت
            </WqButton>
            <WqButton
              variant="secondary"
              block
              :disabled="busyId !== null"
              @click="cancelModalOpen = false"
            >
              انصراف
            </WqButton>
          </div>
        </div>
      </template>
    </UModal>
  </div>
</template>
