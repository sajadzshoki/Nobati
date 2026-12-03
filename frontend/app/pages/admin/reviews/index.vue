<script setup lang="ts">
import type { AdminReviewItem } from '~/types/admin'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'نظارت نظرات | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()

const items = ref<AdminReviewItem[]>([])
const loading = ref(true)
const statusFilter = ref<string>('pending')

async function load() {
  loading.value = true
  try {
    const res = await services.admin.listReviews({
      status: statusFilter.value || undefined,
      perPage: 50
    })
    items.value = res.items
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در دریافت نظرات')
  } finally {
    loading.value = false
  }
}

async function moderate(id: string, decision: 'approved' | 'rejected') {
  try {
    await services.admin.moderateReview(id, decision)
    toast.success(decision === 'approved' ? 'نظر تأیید و منتشر شد.' : 'نظر رد شد.')
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در بررسی نظر')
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
        <h1 class="text-xl font-bold text-slate-900 dark:text-white">مدیریت و نظارت نظرات</h1>
        <p class="mt-0.5 text-xs text-slate-500">تایید یا رد نظرات ثبت‌شده برای کسب‌وکارها</p>
      </div>
      <select
        v-model="statusFilter"
        class="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
      >
        <option value="pending">در انتظار تایید</option>
        <option value="approved">تاییدشده</option>
        <option value="rejected">ردشده</option>
        <option value="">همه</option>
      </select>
    </div>

    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p v-if="loading" class="py-6 text-center text-xs text-slate-400">در حال بارگذاری...</p>
      <p v-else-if="items.length === 0" class="py-6 text-center text-xs text-slate-400">موردی یافت نشد.</p>
      <div v-else class="divide-y divide-slate-100 dark:divide-slate-800">
        <div
          v-for="rev in items"
          :key="rev.id"
          class="flex flex-wrap items-start justify-between gap-3 py-3"
        >
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold">
              {{ rev.businessName }} · <span class="text-amber-600">★ {{ toFaDigits(rev.rating) }}</span>
            </p>
            <p class="mt-1 text-xs text-slate-600 dark:text-slate-300">{{ rev.comment }}</p>
            <p class="mt-1 text-xs text-slate-400">نویسنده: {{ rev.authorName }} · وضعیت: {{ rev.status }}</p>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <button
              v-if="rev.status !== 'approved'"
              type="button"
              class="rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
              @click="moderate(rev.id, 'approved')"
            >
              تایید
            </button>
            <button
              v-if="rev.status !== 'rejected'"
              type="button"
              class="rounded-xl border border-rose-200 px-3 py-1.5 text-xs text-rose-600"
              @click="moderate(rev.id, 'rejected')"
            >
              رد
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
