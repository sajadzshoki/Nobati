<script setup lang="ts">
import type { AdminDiscountItem } from '~/types/admin'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'کدهای تخفیف | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()

const items = ref<AdminDiscountItem[]>([])
const loading = ref(true)
const saving = ref(false)

const form = reactive({
  code: '',
  title: '',
  type: 'percent' as 'percent' | 'fixed_toman',
  value: 10,
  maxDiscountToman: '' as string,
  minOrderToman: 0,
  usageLimitPerUser: 1
})

async function load() {
  loading.value = true
  try {
    const res = await services.admin.listDiscounts({ perPage: 50 })
    items.value = res.items
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در دریافت کدهای تخفیف')
  } finally {
    loading.value = false
  }
}

async function createDiscount() {
  if (!form.code.trim() || !form.title.trim()) {
    toast.warning('کد و عنوان تخفیف الزامی است.')
    return
  }
  saving.value = true
  try {
    await services.admin.createDiscount({
      code: form.code.trim().toUpperCase(),
      title: form.title.trim(),
      type: form.type,
      value: Number(form.value),
      maxDiscountToman: form.maxDiscountToman ? Number(form.maxDiscountToman) : null,
      minOrderToman: Number(form.minOrderToman || 0),
      usageLimitPerUser: Number(form.usageLimitPerUser || 1),
      isActive: true
    })
    form.code = ''
    form.title = ''
    toast.success('کد تخفیف ایجاد شد.')
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در ایجاد کد تخفیف')
  } finally {
    saving.value = false
  }
}

async function toggleActive(item: AdminDiscountItem) {
  try {
    await services.admin.updateDiscount(item.id, { isActive: !item.isActive })
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در تغییر وضعیت')
  }
}

async function removeDiscount(id: string) {
  try {
    await services.admin.deleteDiscount(id)
    toast.success('کد تخفیف حذف شد.')
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در حذف کد')
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-xl font-bold text-slate-900 dark:text-white">کدهای تخفیف</h1>
      <p class="mt-0.5 text-xs text-slate-500">ساخت و مدیریت کدهای درصدی یا مبلغ ثابت برای رزرو نوبت</p>
    </div>

    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 class="mb-3 text-sm font-bold">ایجاد کد تخفیف جدید</h2>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <input
          v-model="form.code"
          type="text"
          dir="ltr"
          placeholder="کد (مثلاً SPRING20)"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <input
          v-model="form.title"
          type="text"
          placeholder="عنوان تخفیف"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <select
          v-model="form.type"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="percent">درصدی (%)</option>
          <option value="fixed_toman">مبلغ ثابت (تومان)</option>
        </select>
        <input
          v-model.number="form.value"
          type="number"
          placeholder="مقدار"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <input
          v-model="form.maxDiscountToman"
          type="number"
          placeholder="سقف تخفیف تومان (اختیاری)"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <button
          type="button"
          class="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          :disabled="saving"
          @click="createDiscount"
        >
          {{ saving ? 'در حال ثبت...' : 'ایجاد کد' }}
        </button>
      </div>
    </section>

    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <p v-if="loading" class="py-6 text-center text-xs text-slate-400">در حال بارگذاری...</p>
      <p v-else-if="items.length === 0" class="py-6 text-center text-xs text-slate-400">کد تخفیفی نیست.</p>
      <div v-else class="divide-y divide-slate-100 dark:divide-slate-800">
        <div
          v-for="item in items"
          :key="item.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3"
        >
          <div>
            <p class="text-sm font-bold">
              <span class="font-mono text-teal-600">{{ item.code }}</span> — {{ item.title }}
            </p>
            <p class="text-xs text-slate-500">
              {{ item.type === 'percent' ? `${toFaDigits(item.value)}٪` : formatToman(item.value) }}
              · مصرف‌شده: {{ toFaDigits(item.usedCount) }}
              · {{ item.isActive ? 'فعال' : 'غیرفعال' }}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700"
              @click="toggleActive(item)"
            >
              {{ item.isActive ? 'غیرفعال‌سازی' : 'فعال‌سازی' }}
            </button>
            <button
              type="button"
              class="rounded-xl border border-rose-200 px-3 py-1.5 text-xs text-rose-600"
              @click="removeDiscount(item.id)"
            >
              حذف
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
