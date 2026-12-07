<script setup lang="ts">
/**
 * پروفایل مشتری — «فضای شخصی کاربر و مرکز کنترل اپلیکیشن».
 *
 * سلسله‌مراتب:
 *   هویت  →  آمار سریع  →  اطلاعات شخصی  →  تنظیمات  →  عملیات حساب (جدا)
 */
definePageMeta({ access: 'auth' })
useHead({ title: 'پروفایل' })

const { profile, initializing, error, load } = useUserProfile()
const {
  upcoming,
  past,
  loaded: bookingsLoaded,
  listPending: bookingsPending,
  ensure: ensureBookings
} = useCustomerBookings()
const { isSystemAdmin } = useAuth()
const { availableModes, currentMode, canSwitchMode, modeContextLabel, isAdmin } = useUserMode()
const hasAdminAccess = computed(() => isAdmin.value || isSystemAdmin.value)
const { count: savedCount } = useSavedBusinesses()
const { confirmOpen, pending: logoutPending, request: askLogout, confirmLogout, cancel } = useLogout()
const { label: themeLabel } = useThemePreference()

const modeSwitcherOpen = useState<boolean>('ui:mode-switcher', () => false)

onMounted(() => {
  void Promise.all([load(), ensureBookings()])
})

const totalBookedCount = computed(() => upcoming.value.length + past.value.length)
const pastCount = computed(() => past.value.length)
const userPoints = computed(() => {
  const completedCount = past.value.filter(b => b.status === 'completed').length
  return completedCount * 20 + upcoming.value.length * 2
})

const modeLabel = computed(() => {
  const meta = MODE_META[currentMode.value]
  return modeContextLabel(currentMode.value) ?? meta.label
})
</script>

<template>
  <div class="pb-6">
    <AppPageHeader title="پروفایل" subtitle="حساب شما، تنظیمات و دسترسی‌ها" />

    <!-- خطای بارگذاری — صفحه شکسته نمی‌شود -->
    <AppErrorState
      v-if="error"
      title="پروفایل باز نشد"
      :description="error"
      retryable
      @retry="load()"
    />

    <template v-else>
      <!-- هویت -->
      <ProfileIdentity :user="profile" :loading="initializing" />

      <!-- آمار سریع -->
      <ProfileStatsStrip
        :total-booked="totalBookedCount"
        :points="userPoints"
        :past-count="pastCount"
        :loading="initializing || (!bookingsLoaded && bookingsPending)"
      />

      <!-- اطلاعات شخصی -->
      <SettingsSection
        v-if="!initializing"
        title="اطلاعات شخصی"
        description="آنچه کسب‌وکارها و نوبت‌های شما را مشخص می‌کند"
      >
        <SettingsInfoRow
          icon="i-lucide-smartphone"
          icon-tone="primary"
          title="شمارهٔ موبایل"
          :value="profile ? formatPhoneFa(profile.phone) : '—'"
          ltr
          locked
        />

        <SettingsRow
          to="/profile/edit"
          icon="i-lucide-pencil-line"
          icon-tone="primary"
          title="ویرایش پروفایل"
          subtitle="نام و تصویر پروفایل"
        />

        <template #footer>
          تغییر شمارهٔ موبایل به جریان تأیید پیامکی نیاز دارد و در فازهای بعد
          فعال می‌شود؛ فعلاً همین شمارهٔ ورود شماست.
        </template>
      </SettingsSection>

      <!-- تنظیمات -->
      <SettingsSection v-if="!initializing" title="تنظیمات">
        <SettingsRow
          to="/invites"
          icon="i-lucide-mail"
          icon-tone="success"
          title="دعوت‌نامه‌های همکاری"
          subtitle="مشاهده و پذیرش دعوت کسب‌وکارها برای کارمندان"
        />
        <SettingsRow
          to="/settings"
          icon="i-lucide-palette"
          icon-tone="primary"
          title="ظاهر و حالت نمایش"
          :value="themeLabel"
        />
        <SettingsRow
          to="/notifications"
          icon="i-lucide-bell"
          icon-tone="primary"
          title="اعلان‌ها"
          subtitle="یادآوری نوبت‌ها و پیام‌ها"
        />
        <SettingsRow
          to="/support"
          icon="i-lucide-life-buoy"
          icon-tone="warning"
          title="پشتیبانی و تیکت‌ها"
          subtitle="ارسال پیام و پیگیری پاسخ تیم پشتیبانی"
        />
        <SettingsInfoRow
          icon="i-lucide-shield-check"
          icon-tone="success"
          title="وضعیت حساب"
          value="فعال"
        />
        <SettingsRow
          v-if="canSwitchMode"
          icon="i-lucide-repeat"
          icon-tone="warning"
          title="حالت حساب"
          :subtitle="`${toFaDigits(availableModes.length)} قابلیت فعال روی یک حساب`"
          :value="modeLabel"
          @click="modeSwitcherOpen = true"
        />
        <SettingsRow
          v-if="hasAdminAccess"
          to="/admin"
          icon="i-lucide-shield"
          icon-tone="primary"
          title="پنل مدیریت سیستم"
          subtitle="مدیریت کاربران، کسب‌وکارها، نوبت‌ها و استردادها"
        />
        <SettingsRow
          v-if="hasAdminAccess"
          to="/admin/banners"
          icon="i-lucide-images"
          icon-tone="warning"
          title="مدیریت بنرهای صفحهٔ خانه"
          subtitle="افزودن و ویرایش بنرهای کاروسل"
        />
        <template #footer>
          فهرست نشان‌شده‌های شما: {{ toFaDigits(savedCount) }} کسب‌وکار — از تب
          «نشان‌شده‌ها» در دسترس است.
        </template>
      </SettingsSection>

      <!-- عملیات حساب — جدا از ناوبری عادی -->
      <SettingsSection
        title="حساب کاربری"
        description="اقدامات حساس روی حساب"
        tone="danger"
      >
        <SettingsRow
          icon="i-lucide-log-out"
          title="خروج از حساب"
          subtitle="برای ادامهٔ رزروها دوباره وارد شوید"
          destructive
          :chevron="false"
          @click="askLogout"
        />
      </SettingsSection>
    </template>

    <WqConfirm
      v-model:open="confirmOpen"
      title="خروج از حساب؟"
      description="نشست شما بسته می‌شود و برای دیدن نوبت‌ها و کسب‌وکارهای نشان‌شده باید دوباره با شمارهٔ موبایل وارد شوید."
      tone="destructive"
      confirm-label="خروج از حساب"
      cancel-label="می‌مانم"
      :loading="logoutPending"
      @confirm="confirmLogout"
      @cancel="cancel"
    />
  </div>
</template>
