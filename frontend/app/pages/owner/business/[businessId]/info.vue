<script setup lang="ts">
/**
 * اطلاعات و تنظیمات کسب‌وکار — نمایش و ویرایش زنده (`PATCH /owner/businesses/:id`).
 */
import type { BusinessCategory, BusinessPaymentMode } from '~/types/business'
import { formatFaDate } from '~/utils/datetime'

definePageMeta({ access: 'auth', capability: 'business', tabbar: false })

const route = useRoute()
const toast = useAppToast()
const services = useServices()
const { syncOne } = useOwnerBusinesses()

const routeBusinessId = computed(() => String(route.params.businessId ?? ''))
const { phase, businessId, boot, business, category, accessMessage } =
  useOwnerBusinessEntry(routeBusinessId)

const accessKind = computed(() =>
  phase.value === 'forbidden' || phase.value === 'not_found' ? phase.value : null
)

const categories = ref<BusinessCategory[]>([])
const editing = ref(false)
const saving = ref(false)
const formError = ref<string | null>(null)

const form = reactive({
  name: '',
  categoryId: '',
  phone: '',
  city: '',
  district: '',
  street: '',
  description: '',
  paymentMode: 'online_zarinpal' as BusinessPaymentMode,
  concurrentCapacity: 1,
  cancelMinMinutesBeforeStart: '' as string | number
})

function populateForm() {
  const b = business.value
  if (!b) return
  form.name = b.name
  form.categoryId = b.categoryId
  form.phone = b.phone ?? ''
  form.city = b.address.city
  form.district = b.address.district
  form.street = b.address.street ?? ''
  form.description = b.description
  form.paymentMode = b.paymentMode ?? 'online_zarinpal'
  form.concurrentCapacity = b.concurrentCapacity ?? 1
  form.cancelMinMinutesBeforeStart = b.cancelMinMinutesBeforeStart ?? ''
}

async function enterAndLoad() {
  await boot()
  if (phase.value === 'ok') {
    populateForm()
    try {
      categories.value = await services.businesses.listCategories()
    }
    catch {
      // دسته‌ها فقط برای تغییر دسته‌بندی لازمند
    }
  }
}

onMounted(enterAndLoad)

function openEdit() {
  populateForm()
  formError.value = null
  editing.value = true
}

async function saveChanges() {
  if (!businessId.value) return
  formError.value = null
  if (form.name.trim().length < 2) {
    formError.value = 'نام کسب‌وکار باید دست‌کم ۲ حرف باشد.'
    return
  }

  saving.value = true
  try {
    const cancelVal =
      form.cancelMinMinutesBeforeStart === '' || form.cancelMinMinutesBeforeStart === null
        ? null
        : Number(form.cancelMinMinutesBeforeStart)

    const updated = await services.owner.updateBusiness(businessId.value, {
      name: form.name.trim(),
      categoryId: form.categoryId || undefined,
      phone: form.phone.trim() || null,
      city: form.city.trim(),
      district: form.district.trim(),
      street: form.street.trim() || null,
      description: form.description.trim(),
      paymentMode: form.paymentMode,
      concurrentCapacity: Number(form.concurrentCapacity) || 1,
      cancelMinMinutesBeforeStart: cancelVal
    })
    syncOne(updated)
    await boot()
    editing.value = false
    toast.success('اطلاعات کسب‌وکار به‌روزرسانی شد.')
  }
  catch (err) {
    const msg = toServiceError(err).message || 'ذخیرهٔ تغییرات ممکن نشد.'
    formError.value = msg
    toast.error(msg)
  }
  finally {
    saving.value = false
  }
}

const rows = computed(() => {
  const b = business.value
  if (!b) return null
  const rating =
    b.rating.count > 0
      ? `${new Intl.NumberFormat('fa-IR').format(b.rating.average)} از ۵ · ${toFaDigits(b.rating.count)} نظر`
      : 'هنوز نظری ثبت نشده'
  return {
    status: businessStatusMeta(b.status),
    phone: b.phone ? formatPhoneFa(b.phone) : 'شماره‌ای ثبت نشده',
    address: [b.address.street, b.address.district, b.address.city].filter(Boolean).join('، ') || 'ثبت نشده',
    rating,
    since: formatFaDate(b.createdAt),
    gallery: toFaDigits(b.gallery.length),
    verified: b.isVerified ? 'تأییدشده' : 'تأیید نشده',
    paymentMode: b.paymentMode === 'at_venue' ? 'پرداخت در محل' : 'پرداخت آنلاین (زرین‌پال)',
    capacity: toFaDigits(b.concurrentCapacity ?? 1),
    cancelWindow: b.cancelMinMinutesBeforeStart !== undefined && b.cancelMinMinutesBeforeStart !== null
      ? `${toFaDigits(b.cancelMinMinutesBeforeStart)} دقیقه پیش از شروع`
      : 'پیش‌فرض پلتفرم (۱۲۰ دقیقه)'
  }
})
</script>

<template>
  <div class="pb-10">
    <AppBackHeader
      title="اطلاعات کسب‌وکار"
      :subtitle="business?.name ?? undefined"
      :to="businessId ? `/owner/business/${businessId}` : '/owner'"
    >
      <template #actions>
        <WqButton
          v-if="business && !editing"
          size="sm"
          variant="secondary"
          icon="i-lucide-pencil"
          @click="openEdit"
        >
          ویرایش
        </WqButton>
      </template>
    </AppBackHeader>

    <AppLoadingState v-if="phase === 'loading'" label="در حال دریافت اطلاعات…" :rows="5" />

    <OwnerAccessState
      v-else-if="accessKind"
      :access="accessKind"
      :message="accessMessage"
    />

    <AppErrorState
      v-else-if="phase === 'error'"
      title="اطلاعات کسب‌وکار باز نشد"
      :description="accessMessage ?? undefined"
      retryable
      @retry="enterAndLoad"
    />

    <!-- حالت ویرایش -->
    <form
      v-else-if="business && editing"
      class="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4"
      @submit.prevent="saveChanges"
    >
      <div
        v-if="formError"
        class="rounded-xl border border-error-border bg-error-soft p-3 text-sm text-error"
        role="alert"
      >
        {{ formError }}
      </div>

      <div>
        <label class="t-label mb-1.5 block text-foreground-strong">نام کسب‌وکار *</label>
        <input
          v-model="form.name"
          type="text"
          required
          class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
        >
      </div>

      <div v-if="categories.length > 0">
        <label class="t-label mb-1.5 block text-foreground-strong">دسته‌بندی</label>
        <select
          v-model="form.categoryId"
          class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
        >
          <option v-for="cat in categories" :key="cat.id" :value="cat.id">
            {{ cat.name }}
          </option>
        </select>
      </div>

      <div>
        <label class="t-label mb-1.5 block text-foreground-strong">تلفن تماس</label>
        <input
          v-model="form.phone"
          type="tel"
          dir="ltr"
          class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
        >
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label class="t-label mb-1.5 block text-foreground-strong">شهر</label>
          <input
            v-model="form.city"
            type="text"
            class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
          >
        </div>
        <div>
          <label class="t-label mb-1.5 block text-foreground-strong">محله / منطقه</label>
          <input
            v-model="form.district"
            type="text"
            class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
          >
        </div>
      </div>

      <div>
        <label class="t-label mb-1.5 block text-foreground-strong">خیابان و پلاک</label>
        <input
          v-model="form.street"
          type="text"
          class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
        >
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label class="t-label mb-1.5 block text-foreground-strong">روش پرداخت پیش‌فرض</label>
          <select
            v-model="form.paymentMode"
            class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
          >
            <option value="online_zarinpal">پرداخت آنلاین (زرین‌پال)</option>
            <option value="at_venue">پرداخت در محل</option>
          </select>
        </div>
        <div>
          <label class="t-label mb-1.5 block text-foreground-strong">ظرفیت هم‌زمان (بدون انتخاب پرسنل)</label>
          <input
            v-model.number="form.concurrentCapacity"
            type="number"
            min="1"
            max="50"
            dir="ltr"
            class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
          >
        </div>
      </div>

      <div>
        <label class="t-label mb-1.5 block text-foreground-strong">مهلت لغو نوبت (دقیقه پیش از شروع)</label>
        <input
          v-model="form.cancelMinMinutesBeforeStart"
          type="number"
          min="0"
          max="10080"
          dir="ltr"
          placeholder="خالی = پیش‌فرض ۱۲۰ دقیقه"
          class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
        >
      </div>

      <div>
        <label class="t-label mb-1.5 block text-foreground-strong">دربارهٔ کسب‌وکار</label>
        <textarea
          v-model="form.description"
          rows="4"
          class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
        />
      </div>

      <div class="flex gap-2">
        <WqButton type="submit" variant="primary" block :loading="saving" icon="i-lucide-check">
          ذخیرهٔ تغییرات
        </WqButton>
        <WqButton type="button" variant="secondary" block :disabled="saving" @click="editing = false">
          انصراف
        </WqButton>
      </div>
    </form>

    <!-- حالت نمایش -->
    <template v-else-if="business && rows">
      <SettingsSection title="هویت">
        <SettingsInfoRow
          icon="i-lucide-store"
          title="نام کسب‌وکار"
          :value="business.name"
        />
        <SettingsInfoRow
          icon="i-lucide-tags"
          title="دستهٔ فعالیت"
          :value="category?.name ?? 'نامشخص'"
        />
        <SettingsInfoRow
          icon="i-lucide-badge-check"
          title="تأیید پلتفرم"
          :value="rows.verified"
        />
        <SettingsInfoRow
          icon="i-lucide-info"
          title="وضعیت کسب‌وکار"
          :subtitle="rows.status.hint"
        >
          <template #trailing>
            <BusinessStatusBadge :status="business.status" />
          </template>
        </SettingsInfoRow>
      </SettingsSection>

      <SettingsSection title="تماس و نشانی">
        <SettingsInfoRow
          icon="i-lucide-phone"
          title="تلفن"
          :value="rows.phone"
          ltr
        />
        <SettingsInfoRow
          icon="i-lucide-map-pin"
          title="نشانی"
          :value="rows.address"
        />
        <SettingsInfoRow
          icon="i-lucide-images"
          title="تصویرهای گالری"
          :value="`${rows.gallery} تصویر`"
        />
      </SettingsSection>

      <SettingsSection title="تنظیمات رزرو و پرداخت">
        <SettingsInfoRow
          icon="i-lucide-credit-card"
          title="روش پرداخت پیش‌فرض"
          :value="rows.paymentMode"
        />
        <SettingsInfoRow
          icon="i-lucide-users"
          title="ظرفیت هم‌زمان"
          :value="`${rows.capacity} نفر`"
        />
        <SettingsInfoRow
          icon="i-lucide-clock-alert"
          title="مهلت لغو نوبت"
          :value="rows.cancelWindow"
        />
      </SettingsSection>

      <SettingsSection title="امتیاز و عضویت">
        <SettingsInfoRow
          icon="i-lucide-star"
          title="میانگین امتیاز"
          :value="rows.rating"
        />
        <SettingsInfoRow
          icon="i-lucide-calendar-plus"
          title="عضویت در نوبتی"
          :value="rows.since"
        />
      </SettingsSection>

      <SettingsSection title="دربارهٔ کسب‌وکار">
        <p class="t-body-sm py-3 leading-7 text-foreground-secondary">
          {{ business.description || 'توضیحی ثبت نشده است.' }}
        </p>
      </SettingsSection>
    </template>
  </div>
</template>
