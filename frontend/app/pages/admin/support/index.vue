<script setup lang="ts">
import type { AdminSupportTicketItem } from '~/types/admin'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'تیکت‌های پشتیبانی | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()

const items = ref<AdminSupportTicketItem[]>([])
const loading = ref(true)
const statusFilter = ref<string>('open')
const replyDrafts = reactive<Record<string, string>>({})

async function load() {
  loading.value = true
  try {
    const res = await services.admin.listSupportTickets({
      status: statusFilter.value || undefined,
      perPage: 50
    })
    items.value = res.items
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در دریافت تیکت‌ها')
  } finally {
    loading.value = false
  }
}

async function sendReply(ticket: AdminSupportTicketItem, nextStatus: 'in_progress' | 'resolved' | 'closed') {
  try {
    await services.admin.replySupportTicket(ticket.id, {
      status: nextStatus,
      adminReply: replyDrafts[ticket.id]?.trim() || undefined
    })
    replyDrafts[ticket.id] = ''
    toast.success('پاسخ و وضعیت تیکت ثبت شد.')
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در پاسخ تیکت')
  }
}

watch(statusFilter, () => {
  void load()
})

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold text-slate-900 dark:text-white">تیکت‌های پشتیبانی</h1>
        <p class="mt-0.5 text-xs text-slate-500">بررسی و پاسخ به درخواست‌های کاربران</p>
      </div>
      <select
        v-model="statusFilter"
        class="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
      >
        <option value="open">باز</option>
        <option value="in_progress">در حال بررسی</option>
        <option value="resolved">پاسخ‌داده‌شده</option>
        <option value="closed">بسته</option>
        <option value="">همه</option>
      </select>
    </div>

    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p v-if="loading" class="py-6 text-center text-xs text-slate-400">در حال بارگذاری...</p>
      <p v-else-if="items.length === 0" class="py-6 text-center text-xs text-slate-400">تیکتی یافت نشد.</p>
      <div v-else class="divide-y divide-slate-100 dark:divide-slate-800">
        <div v-for="t in items" :key="t.id" class="space-y-2 py-4">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm font-bold">{{ t.subject }}</h3>
            <span class="text-xs text-slate-500">{{ t.userName }} ({{ t.userPhone || '—' }})</span>
          </div>
          <p class="text-xs text-slate-600 dark:text-slate-300">{{ t.message }}</p>
          <p v-if="t.adminReply" class="rounded-lg bg-slate-50 p-2 text-xs text-teal-700 dark:bg-slate-950">
            پاسخ قبلی: {{ t.adminReply }}
          </p>
          <div class="flex flex-wrap items-center gap-2 pt-1">
            <input
              v-model="replyDrafts[t.id]"
              type="text"
              placeholder="متن پاسخ پشتیبانی..."
              class="min-w-60 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
            <button
              type="button"
              class="rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
              @click="sendReply(t, 'resolved')"
            >
              ارسال پاسخ و حل‌شده
            </button>
            <button
              type="button"
              class="rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700"
              @click="sendReply(t, 'closed')"
            >
              بستن
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
