<script setup lang="ts">
import type {
  AdminCampaignItem,
  AdminPackageItem,
  AdminSegmentPreview,
  AdminSegmentRuleSpec,
  CampaignRewardType
} from '~/types/admin'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'کمپین‌ها و سگمنت‌ها | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()

const campaigns = ref<AdminCampaignItem[]>([])
const packages = ref<AdminPackageItem[]>([])
const loading = ref(true)
const saving = ref(false)
const previewing = ref(false)
const previewResult = ref<AdminSegmentPreview | null>(null)

const form = reactive({
  name: '',
  messageTitle: '',
  messageBody: '',
  rewardType: 'none' as CampaignRewardType,
  rewardPackageId: '' as string,
  minRegistrationSeq: '' as string,
  maxRegistrationSeq: '' as string,
  bookingStatus: 'any' as 'any' | 'never_booked' | 'has_completed',
  marketingOptInOnly: false
})

function buildRuleSpec(): AdminSegmentRuleSpec {
  const spec: AdminSegmentRuleSpec = {}
  if (form.minRegistrationSeq) spec.minRegistrationSeq = Number(form.minRegistrationSeq)
  if (form.maxRegistrationSeq) spec.maxRegistrationSeq = Number(form.maxRegistrationSeq)
  if (form.bookingStatus !== 'any') spec.bookingStatus = form.bookingStatus
  if (form.marketingOptInOnly) spec.marketingOptInOnly = true
  return spec
}

async function load() {
  loading.value = true
  try {
    const [cmpRes, pkgRes] = await Promise.all([
      services.admin.listCampaigns({ perPage: 50 }),
      services.admin.listPackages({ perPage: 50 })
    ])
    campaigns.value = cmpRes.items
    packages.value = pkgRes.items
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در بارگذاری کمپین‌ها')
  } finally {
    loading.value = false
  }
}

async function previewSegment() {
  previewing.value = true
  try {
    previewResult.value = await services.admin.previewSegment(buildRuleSpec(), 10)
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در پیش‌نمایش سگمنت')
  } finally {
    previewing.value = false
  }
}

async function createCampaign() {
  if (!form.name.trim() || !form.messageTitle.trim() || !form.messageBody.trim()) {
    toast.warning('نام کمپین، عنوان و متن پیام الزامی است.')
    return
  }
  saving.value = true
  try {
    await services.admin.createCampaign({
      name: form.name.trim(),
      channel: 'in_app',
      ruleSpec: buildRuleSpec(),
      rewardType: form.rewardType,
      rewardPackageId: form.rewardType === 'package' && form.rewardPackageId ? form.rewardPackageId : null,
      messageTitle: form.messageTitle.trim(),
      messageBody: form.messageBody.trim()
    })
    form.name = ''
    form.messageTitle = ''
    form.messageBody = ''
    toast.success('کمپین جدید ساخته شد.')
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در ساخت کمپین')
  } finally {
    saving.value = false
  }
}

async function runDryRun(id: string) {
  try {
    const res = await services.admin.dryRunCampaign(id)
    toast.success(`تخمین مخاطبان: ${toFaDigits(res.preview.count)} کاربر`)
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در پیش‌نمایش کمپین')
  }
}

async function executeCampaign(id: string) {
  try {
    const res = await services.admin.executeCampaign(id)
    toast.success(`کمپین برای ${toFaDigits(res.sentCount)} کاربر اجرا شد.`)
    await load()
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در اجرای کمپین')
  }
}

onMounted(() => {
  void load()
})
</script>

<template>
  <div class="space-y-6">
    <div>
      <h1 class="text-xl font-bold text-slate-900 dark:text-white">کمپین‌ها و بخش‌بندی کاربران</h1>
      <p class="mt-0.5 text-xs text-slate-500">
        طراحی سگمنت (بر اساس شمارهٔ ثبت‌نام یا سابقهٔ رزرو)، پیش‌نمایش Dry-Run و اجرای امن
      </p>
    </div>

    <!-- سازنده کمپین و سگمنت -->
    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 class="mb-3 text-sm font-bold">ایجاد کمپین جدید</h2>
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <input
          v-model="form.name"
          type="text"
          placeholder="نام کمپین (مثلاً هدیه اولین ۱۰۰۰ کاربر)"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <input
          v-model="form.messageTitle"
          type="text"
          placeholder="عنوان پیام / اعلان"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <input
          v-model="form.minRegistrationSeq"
          type="number"
          placeholder="از شماره ثبت‌نام (اختیاری)"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <input
          v-model="form.maxRegistrationSeq"
          type="number"
          placeholder="تا شماره ثبت‌نام (اختیاری، مثلاً 1000)"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
        <select
          v-model="form.bookingStatus"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="any">همه وضعیت‌های رزرو</option>
          <option value="never_booked">بدون رزرو تاکنون</option>
          <option value="has_completed">دارای رزرو تکمیل‌شده</option>
        </select>
        <select
          v-model="form.rewardType"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="none">فقط اعلان (بدون پاداش)</option>
          <option value="package">اعطای بسته هدیه</option>
        </select>
        <select
          v-if="form.rewardType === 'package'"
          v-model="form.rewardPackageId"
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 md:col-span-2"
        >
          <option value="">انتخاب بسته پاداش...</option>
          <option v-for="pkg in packages" :key="pkg.id" :value="pkg.id">
            {{ pkg.name }}
          </option>
        </select>
        <textarea
          v-model="form.messageBody"
          rows="2"
          placeholder="متن پیام اعلان برای کاربران هدف..."
          class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 md:col-span-2"
        />
      </div>

      <div class="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          class="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
          :disabled="previewing"
          @click="previewSegment"
        >
          {{ previewing ? 'در حال محاسبه...' : 'پیش‌نمایش سگمنت' }}
        </button>
        <button
          type="button"
          class="rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          :disabled="saving"
          @click="createCampaign"
        >
          {{ saving ? 'در حال ذخیره...' : 'ذخیره پیش‌نویس کمپین' }}
        </button>
      </div>

      <div
        v-if="previewResult"
        class="mt-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs text-teal-900 dark:border-teal-900 dark:bg-teal-950/30 dark:text-teal-200"
      >
        تعداد کاربران منطبق: <strong>{{ toFaDigits(previewResult.count) }}</strong>
      </div>
    </section>

    <!-- فهرست کمپین‌ها -->
    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 class="mb-3 text-sm font-bold">کمپین‌های ثبت‌شده</h2>
      <p v-if="loading" class="py-6 text-center text-xs text-slate-400">در حال بارگذاری...</p>
      <p v-else-if="campaigns.length === 0" class="py-6 text-center text-xs text-slate-400">
        هنوز کمپینی ساخته نشده است.
      </p>
      <div v-else class="divide-y divide-slate-100 dark:divide-slate-800">
        <div
          v-for="cmp in campaigns"
          :key="cmp.id"
          class="flex flex-wrap items-center justify-between gap-3 py-3"
        >
          <div>
            <p class="text-sm font-semibold">{{ cmp.name }}</p>
            <p class="text-xs text-slate-500">
              وضعیت: {{ cmp.status }} · پیش‌نمایش: {{ cmp.dryRunCount ?? '—' }} · اجراشده:
              {{ toFaDigits(cmp.executedCount) }}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              v-if="cmp.status !== 'completed'"
              type="button"
              class="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
              @click="runDryRun(cmp.id)"
            >
              اجرای Dry-Run
            </button>
            <button
              v-if="cmp.status !== 'completed' && cmp.dryRunAt"
              type="button"
              class="rounded-xl bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
              @click="executeCampaign(cmp.id)"
            >
              تأیید و ارسال
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
