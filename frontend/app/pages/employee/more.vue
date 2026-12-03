<script setup lang="ts">
/**
 * بیشتر / حساب کارمند (`/employee/more`)
 */
import type { EmployeeWorkspaceScheduleView } from '~/types/employee-workspace'

definePageMeta({ access: 'auth', capability: 'employee' })
useHead({ title: 'حساب کارمند' })

const services = useServices()
const { user } = useAuth()
const { availableModes, canSwitchMode, currentMode, modeContextLabel } = useUserMode()
const { confirmOpen, pending: logoutPending, request: askLogout, confirmLogout, cancel } = useLogout()
const { label: themeLabel } = useThemePreference()

const modeSwitcherOpen = useState<boolean>('ui:mode-switcher', () => false)
const loading = ref(true)
const scheduleData = ref<EmployeeWorkspaceScheduleView | null>(null)

async function load(): Promise<void> {
  loading.value = true
  try {
    scheduleData.value = await services.employeeWorkspace.getSchedule()
  }
  catch {
    scheduleData.value = null
  }
  finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
})

const modeLabel = computed(() => {
  const meta = MODE_META[currentMode.value]
  return modeContextLabel(currentMode.value) ?? meta.label
})
</script>

<template>
  <div class="pb-8">
    <AppPageHeader title="حساب و تنظیمات کارمند" subtitle="اطلاعات همکاری و دسترسی‌ها" />

    <section class="rounded-xl border border-line bg-surface p-4">
      <div class="flex items-center gap-3">
        <WqAvatar
          :name="scheduleData?.currentEmployment?.fullName || `${user?.firstName ?? ''} ${user?.lastName ?? ''}`"
          :src="user?.avatarUrl ?? null"
          size="lg"
        />
        <div class="min-w-0 flex-1">
          <h2 class="t-h3 text-foreground-strong">
            {{ scheduleData?.currentEmployment?.fullName || `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || 'کارمند نوبتی' }}
          </h2>
          <p class="t-body-sm mt-0.5 text-foreground-secondary">
            {{ scheduleData?.currentEmployment?.businessName ?? 'پنل کارمند' }}
            <span v-if="scheduleData?.currentEmployment?.title">
              · {{ scheduleData.currentEmployment.title }}
            </span>
          </p>
        </div>
      </div>
    </section>

    <SettingsSection title="همکاری و پروفایل">
      <SettingsRow
        to="/invites"
        icon="i-lucide-mail"
        title="دعوت‌نامه‌های همکاری"
        subtitle="مشاهده و پذیرش دعوت کسب‌وکارها"
      />
      <SettingsRow
        to="/employee/schedule"
        icon="i-lucide-calendar-clock"
        title="ساعات کاری و سرویس‌ها"
        :value="scheduleData ? `${toFaDigits(scheduleData.services.length)} سرویس` : undefined"
      />
      <SettingsRow
        to="/profile"
        icon="i-lucide-user-round"
        title="پروفایل شخصی"
        subtitle="ویرایش نام و تصویر حساب کاربری"
      />
      <SettingsRow
        to="/settings"
        icon="i-lucide-palette"
        title="ظاهر و حالت نمایش"
        :value="themeLabel"
      />
      <SettingsRow
        v-if="canSwitchMode"
        icon="i-lucide-repeat"
        title="تغییر نقش حساب"
        :subtitle="`${toFaDigits(availableModes.length)} نقش فعال روی یک حساب`"
        :value="modeLabel"
        @click="modeSwitcherOpen = true"
      />
    </SettingsSection>

    <SettingsSection title="خروج" tone="danger">
      <SettingsRow
        icon="i-lucide-log-out"
        title="خروج از حساب"
        subtitle="نشست فعلی بسته می‌شود"
        destructive
        :chevron="false"
        @click="askLogout"
      />
    </SettingsSection>

    <WqConfirm
      v-model:open="confirmOpen"
      title="خروج از حساب؟"
      description="نشست شما بسته می‌شود و برای مشاهدهٔ برنامهٔ کاری باید دوباره وارد شوید."
      tone="destructive"
      confirm-label="خروج از حساب"
      cancel-label="می‌مانم"
      :loading="logoutPending"
      @confirm="confirmLogout"
      @cancel="cancel"
    />
  </div>
</template>
