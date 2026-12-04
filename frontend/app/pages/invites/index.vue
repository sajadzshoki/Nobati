<script setup lang="ts">
/**
 * دعوت‌نامه‌های همکاری کارمندان (`/invites`).
 * کاربر واردشده می‌تواند دعوت‌نامه‌های صادرشده برای شماره موبایل خود را ببیند و بپذیرد.
 */
import type { MyEmployeeInvite } from '~/types/employee-workspace'

definePageMeta({ access: 'auth', tabbar: false })
useHead({ title: 'دعوت‌نامه‌های همکاری' })

const services = useServices()
const toast = useAppToast()
const { refreshSession } = useAuth()
const { setMode } = useUserMode()

const loading = ref(true)
const loadError = ref<string | null>(null)
const invites = ref<MyEmployeeInvite[]>([])
const acceptingToken = ref<string | null>(null)

async function load(): Promise<void> {
  loading.value = true
  loadError.value = null
  try {
    invites.value = await services.employeeWorkspace.listMyInvites()
  }
  catch (err) {
    loadError.value = toServiceError(err).message || 'فهرست دعوت‌نامه‌ها دریافت نشد.'
  }
  finally {
    loading.value = false
  }
}

onMounted(() => {
  void load()
})

async function accept(invite: MyEmployeeInvite): Promise<void> {
  acceptingToken.value = invite.token
  try {
    await services.employeeWorkspace.acceptInvite(invite.token)
    await refreshSession()
    setMode('employee')
    toast.success(`به عنوان پرسنل به «${invite.businessName}» متصل شدید.`)
    invites.value = invites.value.filter(i => i.id !== invite.id)
    await navigateTo('/employee', { replace: true })
  }
  catch (err) {
    toast.error(toServiceError(err).message || 'پذیرش دعوت‌نامه ممکن نشد.')
  }
  finally {
    acceptingToken.value = null
  }
}
</script>

<template>
  <div class="pb-10">
    <AppBackHeader title="دعوت‌نامه‌های همکاری" subtitle="اتصال به کسب‌وکار به‌عنوان کارمند" to="/profile" />

    <AppLoadingState v-if="loading" label="در حال بررسی دعوت‌نامه‌ها…" :rows="3" />

    <AppErrorState
      v-else-if="loadError"
      title="دعوت‌نامه‌ها دریافت نشد"
      :description="loadError"
      retryable
      @retry="load"
    />

    <AppEmptyState
      v-else-if="invites.length === 0"
      icon="i-lucide-mail-open"
      title="دعوت‌نامهٔ بازی برای شما وجود ندارد"
      description="هر زمان صاحب کسب‌وکاری برای شماره موبایل شما دعوت‌نامه ارسال کند، این‌جا نمایش داده می‌شود."
    >
      <WqButton class="mt-2 min-h-12" variant="secondary" to="/profile">
        بازگشت به پروفایل
      </WqButton>
    </AppEmptyState>

    <div v-else class="flex flex-col gap-3">
      <article
        v-for="invite in invites"
        :key="invite.id"
        class="rounded-xl border border-line bg-surface p-4"
      >
        <div class="flex items-start justify-between gap-2">
          <div>
            <h2 class="t-h3 text-foreground-strong">{{ invite.businessName }}</h2>
            <p class="t-body-sm mt-1 text-foreground-secondary">
              عنوان پرسنل: {{ invite.employeeName }}
            </p>
            <p class="t-caption mt-1 text-foreground-muted">
              اعتبار تا <WqDateTime :value="invite.expiresAt" mode="full" />
            </p>
          </div>
          <span class="t-caption rounded-full border border-primary-border bg-primary-soft px-2.5 py-1 text-primary">
            در انتظار پذیرش
          </span>
        </div>

        <WqButton
          class="mt-4 min-h-12"
          variant="primary"
          block
          icon="i-lucide-user-check"
          :loading="acceptingToken === invite.token"
          :disabled="acceptingToken !== null"
          @click="accept(invite)"
        >
          پذیرش دعوت و ورود به پنل کارمند
        </WqButton>
      </article>
    </div>
  </div>
</template>
