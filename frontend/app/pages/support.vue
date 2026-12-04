<script setup lang="ts">
import type { SupportTicketCategory, SupportTicketItem } from '~/types/wave6'

definePageMeta({ access: 'auth', tabbar: false })
useHead({ title: 'پشتیبانی و تیکت‌ها' })

const services = useServices()
const toast = useAppToast()

const tickets = ref<SupportTicketItem[]>([])
const loading = ref(true)
const submitting = ref(false)

const subject = ref('')
const category = ref<SupportTicketCategory>('booking')
const message = ref('')

const STATUS_LABELS: Record<string, { label: string; color: 'warning' | 'info' | 'success' | 'neutral' }> = {
  open: { label: 'باز', color: 'warning' },
  in_progress: { label: 'در حال بررسی', color: 'info' },
  resolved: { label: 'پاسخ‌داده‌شده', color: 'success' },
  closed: { label: 'بسته', color: 'neutral' }
}

async function load() {
  loading.value = true
  try {
    tickets.value = await services.support.listMine()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در دریافت تیکت‌ها')
  } finally {
    loading.value = false
  }
}

async function createTicket() {
  if (subject.value.trim().length < 3 || message.value.trim().length < 5) {
    toast.warning('عنوان و متن پیام را کامل وارد کنید.')
    return
  }
  submitting.value = true
  try {
    const created = await services.support.create({
      subject: subject.value.trim(),
      category: category.value,
      message: message.value.trim()
    })
    tickets.value.unshift(created)
    subject.value = ''
    message.value = ''
    toast.success('تیکت شما ثبت شد. تیم پشتیبانی به‌زودی پاسخ می‌دهد.')
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در ثبت تیکت')
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="pb-8">
    <AppBackHeader title="پشتیبانی و تیکت‌ها" to="/settings" />

    <!-- فرم ارسال تیکت جدید -->
    <section class="rounded-2xl border border-line bg-surface p-4">
      <h2 class="t-h3 text-foreground-strong">ارسال تیکت جدید</h2>
      <form class="mt-3 flex flex-col gap-3" @submit.prevent="createTicket">
        <div>
          <label class="t-caption block text-foreground-secondary">موضوع</label>
          <input
            v-model="subject"
            type="text"
            placeholder="مثلاً مشکل در پرداخت یا تغییر زمان نوبت"
            class="mt-1 w-full rounded-xl border border-line bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
          >
        </div>
        <div>
          <label class="t-caption block text-foreground-secondary">دسته‌بندی</label>
          <select
            v-model="category"
            class="mt-1 w-full rounded-xl border border-line bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
          >
            <option value="booking">نوبت‌دهی</option>
            <option value="payment">پرداخت و استرداد</option>
            <option value="account">حساب کاربری</option>
            <option value="business">کسب‌وکار</option>
            <option value="other">سایر موارد</option>
          </select>
        </div>
        <div>
          <label class="t-caption block text-foreground-secondary">توضیحات</label>
          <textarea
            v-model="message"
            rows="3"
            placeholder="شرح درخواست یا مشکل خود را بنویسید..."
            class="mt-1 w-full rounded-xl border border-line bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
          />
        </div>
        <WqButton type="submit" variant="primary" size="md" :loading="submitting">
          ثبت تیکت پشتیبانی
        </WqButton>
      </form>
    </section>

    <!-- فهرست تیکت‌ها -->
    <section class="mt-6">
      <h2 class="t-section mb-3 text-foreground-strong">تیکت‌های من</h2>
      <div v-if="loading" class="flex flex-col gap-3">
        <USkeleton v-for="i in 2" :key="i" class="h-24 w-full rounded-xl" />
      </div>
      <div
        v-else-if="tickets.length === 0"
        class="rounded-xl border border-dashed border-line-strong bg-surface-muted p-6 text-center text-sm text-foreground-secondary"
      >
        هنوز تیکتی ثبت نکرده‌اید.
      </div>
      <div v-else class="flex flex-col gap-3">
        <div
          v-for="t in tickets"
          :key="t.id"
          class="rounded-xl border border-line bg-surface p-4"
        >
          <div class="flex items-start justify-between gap-2">
            <h3 class="t-body font-semibold text-foreground-strong">{{ t.subject }}</h3>
            <UBadge :color="STATUS_LABELS[t.status]?.color ?? 'neutral'" variant="soft" size="sm">
              {{ STATUS_LABELS[t.status]?.label ?? t.status }}
            </UBadge>
          </div>
          <p class="t-body-sm mt-2 text-foreground-secondary">{{ t.message }}</p>
          <div
            v-if="t.adminReply"
            class="mt-3 rounded-xl border border-primary/20 bg-primary-soft/20 p-3 text-xs text-foreground"
          >
            <p class="font-semibold text-primary">پاسخ پشتیبانی:</p>
            <p class="mt-1">{{ t.adminReply }}</p>
          </div>
          <p class="t-caption mt-2 text-foreground-muted">{{ formatFaDateTime(t.createdAt) }}</p>
        </div>
      </div>
    </section>
  </div>
</template>
