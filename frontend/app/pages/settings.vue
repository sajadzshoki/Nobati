<script setup lang="ts">
/**
 * تنظیمات — سه گروه معنایی، بدون فهرست «متفرقه»:
 *
 *   ظاهر (تم: سیستم / روشن / تیره)
 *   تنظیمات برنامه (اعلان‌ها — نقطهٔ ورود فاز بعد)
 *   حساب (پروفایل، نشان‌شده‌ها، خروج)
 *
 * تم از یک مدیر متمرکز (`useThemePreference`) خوانده/نوشته می‌شود؛ هیچ صفحه‌ای
 * کلاس `.dark` را دستی تغییر نمی‌دهد و هیچ کامپوننتی برای تم سوییچ کردن رنگ
 * hardcode نمی‌کند — همه‌چیز از توکن‌های معنایی `tokens.css` می‌آید.
 */
definePageMeta({ access: 'auth', tabbar: false })
useHead({ title: 'تنظیمات' })

const toast = useAppToast()
const services = useServices()
const { expireSession } = useAuth()
const { options, preference, resolvedLabel, followsSystem, setPreference } = useThemePreference()
const { count: savedCount } = useSavedBusinesses()
const { confirmOpen, pending, request: askLogout, confirmLogout, cancel } = useLogout()

const deleteOpen = ref(false)
const deletePending = ref(false)

async function confirmDeleteAccount(): Promise<void> {
  deletePending.value = true
  try {
    await services.users.deleteAccount()
    await expireSession()
    deleteOpen.value = false
    toast.success('حساب کاربری شما با موفقیت حذف و داده‌ها ناشناس شد.')
    await navigateTo('/login')
  }
  catch (err) {
    toast.error(toServiceError(err).message || 'امکان حذف حساب در این لحظه وجود ندارد.')
  }
  finally {
    deletePending.value = false
  }
}

function chooseTheme(value: ThemePreference): void {
  if (value === preference.value) return
  const persisted = setPreference(value)
  if (persisted) {
    toast.neutral(
      value === 'system' ? 'حالت نمایش با سیستم شما همگام شد.' : `حالت «${options.find(o => o.value === value)?.label}» فعال شد.`,
      'i-lucide-palette'
    )
    return
  }
  // صادقانه: اگر مرورگر اجازهٔ ذخیره نداد، قول «ماندگاری» نمی‌دهیم
  toast.warning('ترجیح نمایش ذخیره نشد.', {
    description: 'مرورگر اجازهٔ ذخیره نداد؛ تم فقط تا پایان همین نشست تغییر می‌کند.'
  })
}
</script>

<template>
  <div class="pb-6">
    <AppBackHeader title="تنظیمات" to="/profile" />

    <!-- ── ظاهر ── -->
    <SettingsSection
      title="ظاهر"
      description="همین‌جا انتخاب کنید نوبتی روشن باشد یا تیره"
    >
      <div class="flex flex-col gap-2 py-3" role="radiogroup" aria-label="حالت نمایش برنامه">
        <WqSelectCard
          v-for="option in options"
          :key="option.value"
          :title="option.label"
          :description="option.value === 'system' && followsSystem
            ? `اکنون ${resolvedLabel} — از تنظیمات دستگاه`
            : option.description"
          :icon="option.icon"
          :selected="preference === option.value"
          @select="chooseTheme(option.value)"
        />
      </div>

      <template #footer>
        ترجیح نمایش روی همین دستگاه نگه داشته می‌شود؛ با بستن و باز کردن برنامه
        هم همان حالت را می‌بینید و در حالت «هماهنگ با سیستم»، تغییر تمِ دستگاه
        بی‌درخواست شما اعمال می‌شود.
      </template>
    </SettingsSection>

    <!-- ── تنظیمات برنامه ── -->
    <SettingsSection title="تنظیمات برنامه">
      <SettingsRow
        to="/notifications"
        icon="i-lucide-bell"
        title="اعلان‌ها"
        subtitle="یادآوری نوبت، کمپین‌ها و پاسخ پشتیبانی"
      />
      <SettingsRow
        to="/support"
        icon="i-lucide-life-buoy"
        title="پشتیبانی و تیکت‌ها"
        subtitle="ارسال پیام و پیگیری پاسخ تیم پشتیبانی"
      />
      <SettingsRow
        to="/saved"
        icon="i-lucide-bookmark"
        title="کسب‌وکارهای نشان‌شده"
        :value="`${toFaDigits(savedCount)} مورد`"
      />
    </SettingsSection>

    <!-- ── حساب ── -->
    <SettingsSection title="حساب">
      <SettingsRow
        to="/profile"
        icon="i-lucide-user-round"
        title="پروفایل و اطلاعات حساب"
      />
      <SettingsInfoRow
        icon="i-lucide-shield-check"
        title="ورود با پیامک تأیید"
        subtitle="تغییر شمارهٔ موبایل به تأیید پیامکی نیاز دارد"
      />
      <SettingsRow
        to="/legal/terms"
        icon="i-lucide-file-text"
        title="قوانین و شرایط استفاده"
      />
      <SettingsRow
        to="/legal/privacy"
        icon="i-lucide-shield"
        title="حریم خصوصی"
      />
    </SettingsSection>

    <!-- ── عملیات حساس — جدا از ناوبری عادی ── -->
    <SettingsSection tone="danger">
      <SettingsRow
        icon="i-lucide-log-out"
        title="خروج از حساب"
        subtitle="نشست بسته می‌شود و به صفحهٔ ورود می‌روید"
        destructive
        :chevron="false"
        @click="askLogout"
      />
      <SettingsRow
        icon="i-lucide-trash-2"
        title="حذف حساب کاربری"
        subtitle="اطلاعات هویتی ناشناس و همهٔ نشست‌ها باطل می‌شوند"
        destructive
        :chevron="false"
        @click="deleteOpen = true"
      />
    </SettingsSection>

    <p class="t-caption mt-6 text-center">نوبتی — رزرو آنلاین نوبت</p>

    <WqConfirm
      v-model:open="confirmOpen"
      title="خروج از حساب؟"
      description="برای دیدن نوبت‌ها و کسب‌وکارهای نشان‌شده باید دوباره با شمارهٔ موبایل وارد شوید."
      tone="destructive"
      confirm-label="خروج از حساب"
      cancel-label="می‌مانم"
      :loading="pending"
      @confirm="confirmLogout"
      @cancel="cancel"
    />

    <WqConfirm
      v-model:open="deleteOpen"
      title="حذف دائمی حساب کاربری؟"
      description="اطلاعات هویتی شما برای همیشه ناشناس شده و همهٔ نشست‌ها باطل می‌شوند. این عملیات غیرقابل بازگشت است."
      tone="destructive"
      confirm-label="حذف حساب"
      cancel-label="انصراف"
      :loading="deletePending"
      @confirm="confirmDeleteAccount"
    />
  </div>
</template>
