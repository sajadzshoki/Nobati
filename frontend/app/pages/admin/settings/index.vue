<script setup lang="ts">
import type { AdminPlatformSettingItem } from '~/types/admin'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'تنظیمات پلتفرم | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()

const settings = ref<AdminPlatformSettingItem[]>([])
const loading = ref(true)

const keyDraft = ref('cancel_min_minutes_default')
const valueDraft = ref('120')
const descDraft = ref('')

const PRESETS = [
  { key: 'cancel_min_minutes_default', label: 'حداقل مهلت لغو پیش‌فرض (دقیقه)' },
  { key: 'booking_horizon_days_default', label: 'افق زمانی باز رزرو (روز)' },
  { key: 'maintenance_mode', label: 'حالت تعمیرات (true/false)' },
  { key: 'support_phone', label: 'شماره تماس پشتیبانی' },
  { key: 'reviews_auto_approve', label: 'تایید خودکار نظرات (true/false)' }
]

async function load() {
  loading.value = true
  try {
    settings.value = await services.admin.listSettings()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در دریافت تنظیمات')
  } finally {
    loading.value = false
  }
}

async function saveSetting() {
  let parsed: unknown = valueDraft.value
  if (valueDraft.value === 'true') parsed = true
  else if (valueDraft.value === 'false') parsed = false
  else if (/^\d+$/.test(valueDraft.value.trim())) parsed = Number(valueDraft.value.trim())

  try {
    await services.admin.upsertSetting({
      key: keyDraft.value,
      value: parsed,
      description: descDraft.value.trim() || null
    })
    toast.success('تنظیمات ذخیره شد.')
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در ذخیره تنظیمات')
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-xl font-bold text-slate-900 dark:text-white">تنظیمات سراسری پلتفرم</h1>
      <p class="mt-0.5 text-xs text-slate-500">پیکربندی کلیدهای مجاز پلتفرم (همراه با ثبت ممیزی)</p>
    </div>

    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 class="mb-3 text-sm font-bold">به‌روزرسانی تنظیمات</h2>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <select
          v-model="keyDraft"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          <option v-for="p in PRESETS" :key="p.key" :value="p.key">
            {{ p.label }} ({{ p.key }})
          </option>
        </select>
        <input
          v-model="valueDraft"
          type="text"
          dir="ltr"
          placeholder="مقدار"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <button
          type="button"
          class="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          @click="saveSetting"
        >
          ذخیره
        </button>
      </div>
    </section>

    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 class="mb-3 text-sm font-bold">مقادیر فعلی</h2>
      <p v-if="loading" class="py-6 text-center text-xs text-slate-400">در حال بارگذاری...</p>
      <p v-else-if="settings.length === 0" class="py-6 text-center text-xs text-slate-400">
        تنظیم سفارشی ذخیره نشده است.
      </p>
      <div v-else class="divide-y divide-slate-100 dark:divide-slate-800">
        <div v-for="s in settings" :key="s.key" class="flex items-center justify-between gap-3 py-2.5">
          <div>
            <p class="font-mono text-xs font-bold">{{ s.key }}</p>
            <p v-if="s.description" class="text-xs text-slate-500">{{ s.description }}</p>
          </div>
          <span class="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs dark:bg-slate-800">
            {{ JSON.stringify(s.value) }}
          </span>
        </div>
      </div>
    </section>
  </div>
</template>
