<script setup lang="ts">
/**
 * ثبت کسب‌وکار جدید (`/owner/businesses/new`).
 */
import type { BusinessCategory } from '~/types/business'

definePageMeta({ access: 'auth', tabbar: false })
useHead({ title: 'ثبت کسب‌وکار جدید' })

const services = useServices()
const toast = useAppToast()
const { refresh: refreshOwned } = useOwnerBusinesses()
const { refreshSession } = useAuth()

const categories = ref<BusinessCategory[]>([])
const loadingCats = ref(true)

const name = ref('')
const categoryId = ref('')
const city = ref('')
const district = ref('')
const phone = ref('')
const description = ref('')
const submitting = ref(false)
const formError = ref<string | null>(null)

onMounted(async () => {
  try {
    categories.value = await services.businesses.listCategories()
    if (categories.value[0] && !categoryId.value) {
      categoryId.value = categories.value[0].id
    }
  }
  catch {
    toast.error('دریافت دسته‌بندی‌ها ممکن نشد.')
  }
  finally {
    loadingCats.value = false
  }
})

async function submit(): Promise<void> {
  formError.value = null
  if (name.value.trim().length < 2) {
    formError.value = 'نام کسب‌وکار باید دست‌کم ۲ حرف باشد.'
    return
  }
  if (!categoryId.value) {
    formError.value = 'دسته‌بندی فعالیت را انتخاب کنید.'
    return
  }

  submitting.value = true
  try {
    const created = await services.owner.createBusiness({
      name: name.value.trim(),
      categoryId: categoryId.value,
      city: city.value.trim() || undefined,
      district: district.value.trim() || undefined,
      phone: phone.value.trim() || undefined,
      description: description.value.trim() || undefined
    })
    await Promise.all([refreshSession(), refreshOwned()])
    toast.success('کسب‌وکار ثبت شد و در انتظار تأیید است.')
    await navigateTo(`/owner/business/${created.business.id}`)
  }
  catch (err) {
    const message = toServiceError(err).message || 'ثبت کسب‌وکار ممکن نشد.'
    formError.value = message
    toast.error(message)
  }
  finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="pb-10">
    <AppBackHeader title="ثبت کسب‌وکار جدید" to="/owner/businesses" />

    <AppLoadingState v-if="loadingCats" label="در حال بارگذاری دسته‌بندی‌ها…" :rows="4" />

    <form v-else class="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4" @submit.prevent="submit">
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
          v-model="name"
          type="text"
          required
          placeholder="مثال: سالن زیبایی نوبتی"
          class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
        >
      </div>

      <div>
        <label class="t-label mb-1.5 block text-foreground-strong">دسته‌بندی *</label>
        <select
          v-model="categoryId"
          required
          class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
        >
          <option v-for="cat in categories" :key="cat.id" :value="cat.id">
            {{ cat.name }}
          </option>
        </select>
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label class="t-label mb-1.5 block text-foreground-strong">شهر</label>
          <input
            v-model="city"
            type="text"
            placeholder="تهران"
            class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
          >
        </div>
        <div>
          <label class="t-label mb-1.5 block text-foreground-strong">محله / منطقه</label>
          <input
            v-model="district"
            type="text"
            placeholder="سعادت‌آباد"
            class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
          >
        </div>
      </div>

      <div>
        <label class="t-label mb-1.5 block text-foreground-strong">تلفن تماس</label>
        <input
          v-model="phone"
          type="tel"
          dir="ltr"
          placeholder="09123456789"
          class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
        >
      </div>

      <div>
        <label class="t-label mb-1.5 block text-foreground-strong">توضیحات</label>
        <textarea
          v-model="description"
          rows="4"
          placeholder="معرفی کوتاه خدمات و ویژگی‌های کسب‌وکار…"
          class="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 t-body-sm text-foreground focus:border-primary focus:outline-none"
        />
      </div>

      <WqButton type="submit" variant="primary" size="lg" block :loading="submitting" icon="i-lucide-plus">
        ثبت کسب‌وکار
      </WqButton>
    </form>
  </div>
</template>
