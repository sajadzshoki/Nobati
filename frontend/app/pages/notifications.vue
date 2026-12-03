<script setup lang="ts">
import type { AppNotification } from '~/types/notification'

definePageMeta({ access: 'auth', tabbar: false })
useHead({ title: 'اعلان‌ها' })

const services = useServices()
const toast = useAppToast()

const items = ref<AppNotification[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const markingAll = ref(false)

async function load() {
  loading.value = true
  error.value = null
  try {
    items.value = await services.notifications.listMine()
  } catch (err) {
    error.value = toServiceError(err).message || 'خطا در دریافت اعلان‌ها'
  } finally {
    loading.value = false
  }
}

async function openNotification(item: AppNotification) {
  if (!item.isRead) {
    try {
      await services.notifications.markRead(item.id)
      item.isRead = true
    } catch {
      // non-fatal
    }
  }
  if (item.actionUrl && item.actionUrl.startsWith('/')) {
    await navigateTo(item.actionUrl)
  }
}

async function markAll() {
  markingAll.value = true
  try {
    await services.notifications.markAllRead()
    items.value = items.value.map(n => ({ ...n, isRead: true }))
    toast.success('همهٔ اعلان‌ها خوانده شد.')
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در به‌روزرسانی اعلان‌ها')
  } finally {
    markingAll.value = false
  }
}

onMounted(() => {
  void load()
})

const unreadCount = computed(() => items.value.filter(i => !i.isRead).length)

const TYPE_ICONS: Record<string, string> = {
  booking: 'i-lucide-calendar-check-2',
  payment: 'i-lucide-credit-card',
  campaign: 'i-lucide-gift',
  support: 'i-lucide-life-buoy',
  review: 'i-lucide-star',
  system: 'i-lucide-bell'
}
</script>

<template>
  <div class="pb-6">
    <AppBackHeader title="اعلان‌ها" to="/settings" />

    <div class="mb-4 flex items-center justify-between gap-3">
      <p class="t-body-sm text-foreground-secondary">
        <span v-if="unreadCount > 0">{{ toFaDigits(unreadCount) }} اعلان خوانده‌نشده</span>
        <span v-else>همهٔ اعلان‌ها خوانده شده‌اند</span>
      </p>
      <WqButton
        v-if="unreadCount > 0"
        variant="tertiary"
        size="sm"
        :loading="markingAll"
        @click="markAll"
      >
        خواندن همه
      </WqButton>
    </div>

    <div v-if="loading" class="flex flex-col gap-3">
      <USkeleton v-for="i in 3" :key="i" class="h-20 w-full rounded-xl" />
    </div>

    <div v-else-if="error" class="rounded-xl border border-line bg-surface p-6 text-center">
      <p class="t-body text-error">{{ error }}</p>
      <WqButton variant="secondary" size="sm" class="mt-3" @click="load">
        تلاش مجدد
      </WqButton>
    </div>

    <div
      v-else-if="items.length === 0"
      class="rounded-xl border border-dashed border-line-strong bg-surface-muted p-6 text-center"
    >
      <span class="mx-auto flex size-14 items-center justify-center rounded-2xl bg-surface">
        <UIcon name="i-lucide-bell" class="size-6 text-foreground-muted" aria-hidden="true" />
      </span>
      <h2 class="t-h3 mt-3 text-foreground-strong">اعلانی وجود ندارد</h2>
      <p class="t-body-sm mx-auto mt-1 max-w-80 text-foreground-secondary">
        یادآوری نوبت‌ها، تخفیف‌ها و پاسخ‌های پشتیبانی اینجا نمایش داده می‌شوند.
      </p>
    </div>

    <div v-else class="flex flex-col gap-3">
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        :class="[
          'pressable flex w-full items-start gap-3 rounded-xl border p-4 text-start transition',
          item.isRead
            ? 'border-line bg-surface opacity-85'
            : 'border-primary/40 bg-primary-soft/20'
        ]"
        @click="openNotification(item)"
      >
        <span
          :class="[
            'flex size-10 shrink-0 items-center justify-center rounded-xl',
            item.isRead ? 'bg-surface-muted text-foreground-muted' : 'bg-primary-soft text-primary'
          ]"
        >
          <UIcon :name="TYPE_ICONS[item.type] ?? 'i-lucide-bell'" class="size-5" />
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2">
            <h3 class="t-body font-semibold text-foreground-strong">{{ item.title }}</h3>
            <span v-if="!item.isRead" class="size-2 shrink-0 rounded-full bg-primary" />
          </div>
          <p class="t-body-sm mt-1 text-foreground-secondary">{{ item.body }}</p>
          <p class="t-caption mt-2 text-foreground-muted">{{ formatFaDateTime(item.createdAt) }}</p>
        </div>
      </button>
    </div>
  </div>
</template>
