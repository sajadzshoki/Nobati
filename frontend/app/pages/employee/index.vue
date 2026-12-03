<script setup lang="ts">
/**
 * داشبورد کارمند (`/employee`) — نمای کلی برنامهٔ امروز، نوبت بعدی و نوبت‌های نیازمند اقدام.
 */
import type { EmployeeBookingItem, EmployeeDashboard } from '~/types/employee-workspace'

definePageMeta({ access: 'auth', capability: 'employee' })
useHead({ title: 'داشبورد کارمند' })

const services = useServices()
const toast = useAppToast()

const selectedEmployeeId = ref<string | undefined>(undefined)
const loading = ref(true)
const loadError = ref<string | null>(null)
const dashboard = ref<EmployeeDashboard | null>(null)
const busyId = ref<string | null>(null)

async function load(): Promise<void> {
  loading.value = true
  loadError.value = null
  try {
    dashboard.value = await services.employeeWorkspace.getDashboard(selectedEmployeeId.value)
    if (!selectedEmployeeId.value && dashboard.value.currentEmployment) {
      selectedEmployeeId.value = dashboard.value.currentEmployment.employeeId
    }
  }
  catch (err) {
    loadError.value = toServiceError(err).message || 'داشبورد کارمند دریافت نشد.'
  }
  finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
})

function selectEmployment(employeeId: string): void {
  if (selectedEmployeeId.value === employeeId) return
  selectedEmployeeId.value = employeeId
  void load()
}

async function runAction(
  booking: EmployeeBookingItem,
  action: 'confirm' | 'complete' | 'no-show'
): Promise<void> {
  busyId.value = booking.id
  try {
    if (action === 'confirm') {
      await services.employeeWorkspace.confirmBooking(booking.id)
      toast.success('نوبت تأیید شد.')
    }
    else if (action === 'complete') {
      await services.employeeWorkspace.completeBooking(booking.id)
      toast.success('نوبت به‌عنوان تکمیل‌شده ثبت شد.')
    }
    else {
      await services.employeeWorkspace.markNoShowBooking(booking.id)
      toast.neutral('عدم حضور مشتری ثبت شد.')
    }
    await load()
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
  <div class="pb-8">
    <AppPageHeader
      title="داشبورد کارمند"
      :subtitle="dashboard?.currentEmployment
        ? `${dashboard.currentEmployment.businessName}${dashboard.currentEmployment.title ? ` · ${dashboard.currentEmployment.title}` : ''}`
        : 'برنامهٔ کاری و نوبت‌های تخصیص‌یافته'"
    >
      <template #actions>
        <WqButton size="sm" variant="secondary" icon="i-lucide-mail" to="/invites">
          دعوت‌نامه‌ها
        </WqButton>
      </template>
    </AppPageHeader>

    <AppLoadingState v-if="loading" label="در حال دریافت داشبورد…" :rows="4" />

    <AppErrorState
      v-else-if="loadError"
      title="داشبورد باز نشد"
      :description="loadError"
      retryable
      @retry="load"
    />

    <AppEmptyState
      v-else-if="!dashboard || dashboard.employments.length === 0"
      icon="i-lucide-briefcase-business"
      title="هنوز به کسب‌وکاری متصل نیستید"
      description="اگر صاحب کسب‌وکاری برای شما دعوت‌نامه فرستاده، از بخش دعوت‌نامه‌ها آن را بپذیرید."
    >
      <WqButton class="mt-2 min-h-12" icon="i-lucide-mail" to="/invites">
        بررسی دعوت‌نامه‌ها
      </WqButton>
    </AppEmptyState>

    <template v-else>
      <!-- سوییچ بین کسب‌وکارها در صورت عضویت در بیش از یک مجموعه -->
      <div v-if="dashboard.employments.length > 1" class="mb-4 flex gap-2 overflow-x-auto pb-1">
        <button
          v-for="emp in dashboard.employments"
          :key="emp.employeeId"
          type="button"
          class="pressable shrink-0 rounded-full border px-3.5 py-1.5 t-body-sm transition-colors"
          :class="
            dashboard.currentEmployment?.employeeId === emp.employeeId
              ? 'border-primary-border bg-primary-soft font-medium text-primary'
              : 'border-line bg-surface text-foreground-secondary hover:border-line-strong'
          "
          @click="selectEmployment(emp.employeeId)"
        >
          {{ emp.businessName }}
        </button>
      </div>

      <!-- شاخص‌های کلیدی -->
      <section class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div class="rounded-xl border border-line bg-surface p-3.5">
          <p class="t-caption text-foreground-muted">نوبت‌های امروز</p>
          <p class="t-h2 t-num mt-1 text-foreground-strong">{{ toFaDigits(dashboard.metrics.todayCount) }}</p>
        </div>
        <div class="rounded-xl border border-line bg-surface p-3.5">
          <p class="t-caption text-foreground-muted">نوبت‌های پیش‌رو</p>
          <p class="t-h2 t-num mt-1 text-foreground-strong">{{ toFaDigits(dashboard.metrics.upcomingCount) }}</p>
        </div>
        <div class="rounded-xl border border-line bg-surface p-3.5">
          <p class="t-caption text-foreground-muted">در انتظار تأیید</p>
          <p class="t-h2 t-num mt-1 text-warning">{{ toFaDigits(dashboard.metrics.pendingCount) }}</p>
        </div>
        <div class="rounded-xl border border-line bg-surface p-3.5">
          <p class="t-caption text-foreground-muted">تکمیل‌شده</p>
          <p class="t-h2 t-num mt-1 text-success">{{ toFaDigits(dashboard.metrics.completedCount) }}</p>
        </div>
      </section>

      <!-- نوبت بعدی -->
      <WqSectionHeader title="نوبت بعدی" class="mt-5">
        <article
          v-if="dashboard.next"
          class="rounded-xl border border-primary-border/60 bg-surface p-4"
        >
          <div class="flex items-start justify-between gap-2">
            <div>
              <h2 class="t-h3 text-foreground-strong">{{ dashboard.next.customerName }}</h2>
              <p class="t-body-sm mt-0.5 text-foreground-secondary">
                {{ dashboard.next.serviceName }} · {{ dashboard.next.businessName }}
              </p>
            </div>
            <WqStatusBadge :status="dashboard.next.status" />
          </div>

          <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line-subtle pt-3">
            <span class="t-body-sm flex items-center gap-1.5 text-foreground-secondary">
              <UIcon name="i-lucide-clock" class="size-4 text-primary" />
              <WqDateTime :value="dashboard.next.start" mode="full" />
              ·
              <WqDateTime :value="dashboard.next.start" mode="time" />
            </span>
            <WqPrice :amount="dashboard.next.price" size="sm" />
          </div>

          <div
            v-if="dashboard.next.status === 'pending' || dashboard.next.status === 'confirmed'"
            class="mt-3 flex flex-wrap gap-2 border-t border-line-subtle pt-3"
          >
            <WqButton
              v-if="dashboard.next.status === 'pending'"
              size="sm"
              variant="primary"
              icon="i-lucide-check"
              :loading="busyId === dashboard.next.id"
              :disabled="busyId !== null"
              @click="runAction(dashboard.next, 'confirm')"
            >
              تأیید نوبت
            </WqButton>
            <WqButton
              v-if="dashboard.next.status === 'confirmed'"
              size="sm"
              variant="primary"
              icon="i-lucide-check-check"
              :loading="busyId === dashboard.next.id"
              :disabled="busyId !== null"
              @click="runAction(dashboard.next, 'complete')"
            >
              تکمیل شد
            </WqButton>
            <WqButton
              v-if="dashboard.next.status === 'confirmed'"
              size="sm"
              variant="secondary"
              icon="i-lucide-user-x"
              :loading="busyId === dashboard.next.id"
              :disabled="busyId !== null"
              @click="runAction(dashboard.next, 'no-show')"
            >
              عدم حضور
            </WqButton>
          </div>
        </article>
        <p v-else class="t-body-sm rounded-xl border border-dashed border-line-strong bg-surface p-4 text-foreground-secondary">
          نوبت پیش‌روی فعالی برای شما ثبت نشده است.
        </p>
      </WqSectionHeader>

      <!-- نوبت‌های امروز -->
      <WqSectionHeader
        title="برنامهٔ امروز"
        subtitle="فهرست نوبت‌های امروز شما"
        class="mt-5"
      >
        <div v-if="dashboard.today.length === 0" class="rounded-xl border border-dashed border-line-strong bg-surface p-4">
          <p class="t-body-sm text-foreground-secondary">امروز نوبتی برای شما ثبت نشده است.</p>
        </div>
        <div v-else class="flex flex-col gap-2.5">
          <article
            v-for="item in dashboard.today"
            :key="item.id"
            class="rounded-xl border border-line bg-surface p-3.5"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <h3 class="t-body font-semibold text-foreground-strong">{{ item.customerName }}</h3>
                <p class="t-caption mt-0.5 text-foreground-secondary">
                  {{ item.serviceName }} · <WqDateTime :value="item.start" mode="time" /> تا <WqDateTime :value="item.end" mode="time" />
                </p>
              </div>
              <WqStatusBadge :status="item.status" />
            </div>

            <div
              v-if="item.status === 'pending' || item.status === 'confirmed'"
              class="mt-2.5 flex flex-wrap gap-2 border-t border-line-subtle pt-2.5"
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
                تأیید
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
        </div>

        <div class="mt-3 grid grid-cols-2 gap-2">
          <WqButton variant="secondary" block icon="i-lucide-clipboard-list" to="/employee/bookings">
            همهٔ نوبت‌ها
          </WqButton>
          <WqButton variant="secondary" block icon="i-lucide-calendar-clock" to="/employee/schedule">
            ساعات کاری من
          </WqButton>
        </div>
      </WqSectionHeader>
    </template>
  </div>
</template>
