<script setup lang="ts">
/**
 * برنامهٔ کاری کارمند (`/employee/schedule`) — نمایش ساعات کاری مؤثر و سرویس‌های اختصاص‌یافته.
 */
import type { EmployeeWorkspaceScheduleView } from '~/types/employee-workspace'

definePageMeta({ access: 'auth', capability: 'employee' })
useHead({ title: 'برنامهٔ کاری من' })

const services = useServices()

const selectedEmployeeId = ref<string | undefined>(undefined)
const loading = ref(true)
const loadError = ref<string | null>(null)
const data = ref<EmployeeWorkspaceScheduleView | null>(null)

async function load(): Promise<void> {
  loading.value = true
  loadError.value = null
  try {
    data.value = await services.employeeWorkspace.getSchedule(selectedEmployeeId.value)
    if (!selectedEmployeeId.value && data.value.currentEmployment) {
      selectedEmployeeId.value = data.value.currentEmployment.employeeId
    }
  }
  catch (err) {
    loadError.value = toServiceError(err).message || 'برنامهٔ کاری دریافت نشد.'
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
</script>

<template>
  <div class="pb-8">
    <AppPageHeader
      title="برنامهٔ کاری"
      :subtitle="data?.currentEmployment ? data.currentEmployment.businessName : 'ساعات حضور و سرویس‌های قابل ارائه'"
    />

    <AppLoadingState v-if="loading" label="در حال دریافت برنامهٔ کاری…" :rows="4" />

    <AppErrorState
      v-else-if="loadError"
      title="برنامهٔ کاری باز نشد"
      :description="loadError"
      retryable
      @retry="load"
    />

    <AppEmptyState
      v-else-if="!data || !data.currentEmployment || !data.schedule"
      icon="i-lucide-calendar-clock"
      title="برنامهٔ کاری ثبت نشده است"
      description="هنوز پروفایل کارمندی فعالی برای حساب شما تنظیم نشده است."
    />

    <template v-else>
      <div v-if="data.employments.length > 1" class="mb-4 flex gap-2 overflow-x-auto pb-1">
        <button
          v-for="emp in data.employments"
          :key="emp.employeeId"
          type="button"
          class="pressable shrink-0 rounded-full border px-3.5 py-1.5 t-body-sm transition-colors"
          :class="
            data.currentEmployment.employeeId === emp.employeeId
              ? 'border-primary-border bg-primary-soft font-medium text-primary'
              : 'border-line bg-surface text-foreground-secondary hover:border-line-strong'
          "
          @click="selectEmployment(emp.employeeId)"
        >
          {{ emp.businessName }}
        </button>
      </div>

      <section class="rounded-xl border border-line bg-surface p-4">
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="t-h3 text-foreground-strong">ساعات حضور هفتگی</h2>
          <span
            class="t-caption rounded-full border px-2.5 py-1"
            :class="
              data.schedule.source === 'custom'
                ? 'border-primary-border bg-primary-soft text-primary'
                : 'border-line bg-surface-muted text-foreground-secondary'
            "
          >
            {{ data.schedule.source === 'custom' ? 'برنامهٔ اختصاصی' : 'مطابق ساعات کاری کسب‌وکار' }}
          </span>
        </div>

        <OwnerScheduleSummary
          :summary="data.schedule.summary"
          footnote="تغییر ساعات کاری از پنل مدیر کسب‌وکار انجام می‌شود."
        />
      </section>

      <WqSectionHeader
        title="سرویس‌های اختصاص‌یافته به شما"
        subtitle="فهرست خدماتی که مشتریان می‌توانند با انتخاب شما رزرو کنند"
        class="mt-5"
      >
        <AppEmptyState
          v-if="data.services.length === 0"
          icon="i-lucide-tags"
          title="هنوز سرویسی اختصاص نیافته"
          description="مدیر کسب‌وکار هنوز خدمتی را به پروفایل شما متصل نکرده است."
        />

        <ul v-else class="flex flex-col gap-2">
          <li
            v-for="svc in data.services"
            :key="svc.id"
            class="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3.5"
          >
            <div class="min-w-0">
              <p class="t-body font-medium text-foreground-strong">{{ svc.name }}</p>
              <p class="t-caption mt-0.5 text-foreground-muted">
                مدت: <WqDuration :minutes="svc.durationMinutes" />
                <span v-if="svc.status !== 'active'"> · غیرفعال</span>
              </p>
            </div>
            <WqPrice :amount="svc.price" size="sm" class="shrink-0" />
          </li>
        </ul>
      </WqSectionHeader>
    </template>
  </div>
</template>
