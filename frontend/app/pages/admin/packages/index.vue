<script setup lang="ts">
import type { AdminPackageItem } from '~/types/admin'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'بسته‌ها و اعتبار | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()

const items = ref<AdminPackageItem[]>([])
const loading = ref(true)
const saving = ref(false)
const grantUserId = ref('')

const form = reactive({
  name: '',
  description: '',
  priceToman: 0,
  isFreeGrant: true,
  validDays: 30,
  includedCredits: 1
})

async function load() {
  loading.value = true
  try {
    const res = await services.admin.listPackages({ perPage: 50 })
    items.value = res.items
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در دریافت بسته‌ها')
  } finally {
    loading.value = false
  }
}

async function createPackage() {
  if (!form.name.trim()) {
    toast.warning('نام بسته الزامی است.')
    return
  }
  saving.value = true
  try {
    await services.admin.createPackage({ ...form, name: form.name.trim() })
    form.name = ''
    form.description = ''
    toast.success('بسته ایجاد شد.')
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در ایجاد بسته')
  } finally {
    saving.value = false
  }
}

async function grantToUser(packageId: string) {
  if (!grantUserId.value.trim()) {
    toast.warning('شناسه کاربر را در کادر بالا وارد کنید.')
    return
  }
  try {
    await services.admin.grantPackage(packageId, grantUserId.value.trim())
    toast.success('بسته به کاربر اعطا شد.')
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در اعطای بسته')
  }
}

async function removePackage(id: string) {
  try {
    await services.admin.deletePackage(id)
    toast.success('بسته حذف شد.')
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در حذف بسته')
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-xl font-bold text-slate-900 dark:text-white">بسته‌ها و اعتبار هدیه</h1>
      <p class="mt-0.5 text-xs text-slate-500">تعریف بسته‌های اعتبار رزرو و اعطای مستقیم یا کمپینی به کاربران</p>
    </div>

    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 class="mb-3 text-sm font-bold">ساخت بسته جدید</h2>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <input
          v-model="form.name"
          type="text"
          placeholder="نام بسته"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <input
          v-model.number="form.includedCredits"
          type="number"
          placeholder="تعداد اعتبار نوبت"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <input
          v-model.number="form.validDays"
          type="number"
          placeholder="مدت اعتبار (روز)"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <input
          v-model="form.description"
          type="text"
          placeholder="توضیحات بسته"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 sm:col-span-2"
        >
        <button
          type="button"
          class="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          :disabled="saving"
          @click="createPackage"
        >
          {{ saving ? 'در حال ثبت...' : 'ایجاد بسته' }}
        </button>
      </div>
    </section>

    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-bold">بسته‌های فعال</h2>
        <input
          v-model="grantUserId"
          type="text"
          dir="ltr"
          placeholder="شناسه کاربر برای اعطای مستقیم (اختیاری)"
          class="w-64 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
      </div>

      <p v-if="loading" class="py-6 text-center text-xs text-slate-400">در حال بارگذاری...</p>
      <div v-else class="divide-y divide-slate-100 dark:divide-slate-800">
        <div
          v-for="pkg in items"
          :key="pkg.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3"
        >
          <div>
            <p class="text-sm font-semibold">{{ pkg.name }}</p>
            <p class="text-xs text-slate-500">
              اعتبار: {{ toFaDigits(pkg.includedCredits) }} · اعتبار زمانی: {{ toFaDigits(pkg.validDays) }} روز
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="rounded-xl border border-teal-200 px-3 py-1.5 text-xs text-teal-700"
              @click="grantToUser(pkg.id)"
            >
              اعطا به کاربر
            </button>
            <button
              type="button"
              class="rounded-xl border border-rose-200 px-3 py-1.5 text-xs text-rose-600"
              @click="removePackage(pkg.id)"
            >
              حذف
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
