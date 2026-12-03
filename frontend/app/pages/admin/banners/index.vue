<script setup lang="ts">
import type { AdminBannerItem } from '~/types/admin'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'بنرها و اعلان همگانی | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()

const banners = ref<AdminBannerItem[]>([])
const loading = ref(true)

const bannerForm = reactive({
  title: '',
  subtitle: '',
  linkUrl: '/search',
  placement: 'home_top' as 'home_top' | 'home_mid' | 'search'
})

const broadcastForm = reactive({
  title: '',
  body: '',
  actionUrl: ''
})

async function load() {
  loading.value = true
  try {
    banners.value = await services.admin.listBanners()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در دریافت بنرها')
  } finally {
    loading.value = false
  }
}

async function createBanner() {
  if (!bannerForm.title.trim()) return
  try {
    await services.admin.createBanner({
      title: bannerForm.title.trim(),
      subtitle: bannerForm.subtitle.trim() || null,
      linkUrl: bannerForm.linkUrl.trim() || null,
      placement: bannerForm.placement,
      isActive: true
    })
    bannerForm.title = ''
    bannerForm.subtitle = ''
    toast.success('بنر اضافه شد.')
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در ثبت بنر')
  }
}

async function toggleBanner(b: AdminBannerItem) {
  try {
    await services.admin.updateBanner(b.id, { isActive: !b.isActive })
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در تغییر وضعیت بنر')
  }
}

async function removeBanner(id: string) {
  try {
    await services.admin.deleteBanner(id)
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در حذف بنر')
  }
}

async function sendBroadcast() {
  if (!broadcastForm.title.trim() || !broadcastForm.body.trim()) {
    toast.warning('عنوان و متن اعلان را وارد کنید.')
    return
  }
  try {
    const res = await services.admin.broadcastNotification({
      title: broadcastForm.title.trim(),
      body: broadcastForm.body.trim(),
      actionUrl: broadcastForm.actionUrl.trim() || null
    })
    broadcastForm.title = ''
    broadcastForm.body = ''
    broadcastForm.actionUrl = ''
    toast.success(`اعلان برای ${toFaDigits(res.sentCount)} کاربر ارسال شد.`)
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در ارسال اعلان همگانی')
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-xl font-bold text-slate-900 dark:text-white">بنرها و اعلان همگانی</h1>
      <p class="mt-0.5 text-xs text-slate-500">مدیریت بنرهای صفحهٔ خانه و ارسال پیام همگانی درون‌برنامه‌ای</p>
    </div>

    <!-- بنر جدید -->
    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 class="mb-3 text-sm font-bold">افزودن بنر جدید</h2>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <input
          v-model="bannerForm.title"
          type="text"
          placeholder="عنوان بنر"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <input
          v-model="bannerForm.subtitle"
          type="text"
          placeholder="زیرعنوان (اختیاری)"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <input
          v-model="bannerForm.linkUrl"
          type="text"
          dir="ltr"
          placeholder="/search"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <button
          type="button"
          class="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          @click="createBanner"
        >
          ثبت بنر
        </button>
      </div>

      <div v-if="!loading && banners.length > 0" class="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
        <div v-for="b in banners" :key="b.id" class="flex items-center justify-between gap-3 py-2.5">
          <div>
            <p class="text-sm font-semibold">{{ b.title }}</p>
            <p class="text-xs text-slate-500">{{ b.placement }} · {{ b.isActive ? 'فعال' : 'غیرفعال' }}</p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="rounded-xl border border-slate-200 px-2.5 py-1 text-xs dark:border-slate-700"
              @click="toggleBanner(b)"
            >
              {{ b.isActive ? 'توقف' : 'فعال' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-rose-200 px-2.5 py-1 text-xs text-rose-600"
              @click="removeBanner(b.id)"
            >
              حذف
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- اعلان همگانی -->
    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 class="mb-3 text-sm font-bold">ارسال اعلان همگانی به کاربران فعال</h2>
      <div class="grid grid-cols-1 gap-3">
        <input
          v-model="broadcastForm.title"
          type="text"
          placeholder="عنوان اعلان"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <textarea
          v-model="broadcastForm.body"
          rows="2"
          placeholder="متن اعلان..."
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        />
        <input
          v-model="broadcastForm.actionUrl"
          type="text"
          dir="ltr"
          placeholder="لینک مقصد اختیاری (مثلاً /search)"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <button
          type="button"
          class="w-fit rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          @click="sendBroadcast"
        >
          ارسال اعلان همگانی
        </button>
      </div>
    </section>
  </div>
</template>
