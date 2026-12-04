<script setup lang="ts">
/**
 * مدیریت بنرهای کاروسل صفحهٔ خانه و ارسال اعلان همگانی — پنل ادمین.
 *
 * فیلدهای اجباری بنر: `image` و `active`
 * فیلدهای اختیاری بنر: `title`، `link` و `order`
 */
import type { Banner, CreateBannerInput, UpdateBannerInput } from '~/types/banner'

definePageMeta({ layout: 'admin', capability: 'admin', tabbar: false, header: false })
useHead({ title: 'بنرها و اعلان همگانی | پنل مدیریت' })

const services = useServices()
const toast = useAppToast()

const {
  allBanners,
  adminLoading,
  adminError,
  loadAll,
  createBanner,
  updateBanner,
  deleteBanner
} = useBanners()

const formOpen = ref(false)
const editingBanner = ref<Banner | null>(null)
const saving = ref(false)

const deleteTarget = ref<Banner | null>(null)
const deleteOpen = ref(false)
const deleting = ref(false)

const broadcastForm = reactive({
  title: '',
  body: '',
  actionUrl: ''
})
const broadcasting = ref(false)

onMounted(() => {
  void loadAll()
})

const activeCount = computed(() => allBanners.value.filter(b => b.active).length)

function openCreate() {
  editingBanner.value = null
  formOpen.value = true
}

function openEdit(banner: Banner) {
  editingBanner.value = banner
  formOpen.value = true
}

async function handleCreate(payload: CreateBannerInput) {
  saving.value = true
  try {
    await createBanner(payload)
    formOpen.value = false
    toast.success('بنر جدید با موفقیت اضافه شد.')
  }
  catch (error) {
    toast.error(toServiceError(error).message)
  }
  finally {
    saving.value = false
  }
}

async function handleUpdate(id: string, payload: UpdateBannerInput) {
  saving.value = true
  try {
    await updateBanner(id, payload)
    formOpen.value = false
    toast.success('بنر با موفقیت به‌روزرسانی شد.')
  }
  catch (error) {
    toast.error(toServiceError(error).message)
  }
  finally {
    saving.value = false
  }
}

async function toggleActive(banner: Banner) {
  try {
    await updateBanner(banner.id, { active: !banner.active })
    toast.success(banner.active ? 'بنر غیرفعال شد.' : 'بنر فعال شد.')
  }
  catch (error) {
    toast.error(toServiceError(error).message)
  }
}

function askDelete(banner: Banner) {
  deleteTarget.value = banner
  deleteOpen.value = true
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  deleting.value = true
  try {
    await deleteBanner(deleteTarget.value.id)
    deleteOpen.value = false
    deleteTarget.value = null
    toast.success('بنر حذف شد.')
  }
  catch (error) {
    toast.error(toServiceError(error).message)
  }
  finally {
    deleting.value = false
  }
}

async function sendBroadcast() {
  if (!broadcastForm.title.trim() || !broadcastForm.body.trim()) {
    toast.warning('عنوان و متن اعلان را وارد کنید.')
    return
  }
  broadcasting.value = true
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
  }
  catch (err) {
    toast.error(toServiceError(err).message || 'خطا در ارسال اعلان همگانی')
  }
  finally {
    broadcasting.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-xl font-bold text-slate-900 dark:text-white">بنرها و اعلان همگانی</h1>
        <p class="mt-0.5 text-xs text-slate-500">
          مدیریت کاروسل زیر دسته‌بندی‌های خانه ({{ toFaDigits(activeCount) }} فعال از {{ toFaDigits(allBanners.length) }} بنر)
        </p>
      </div>
      <div class="flex items-center gap-2">
        <NuxtLink
          to="/"
          class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <UIcon name="i-lucide-external-link" class="size-3.5" />
          <span>مشاهده خانه</span>
        </NuxtLink>
        <WqButton size="sm" icon="i-lucide-plus" @click="openCreate">
          بنر جدید
        </WqButton>
      </div>
    </div>

    <!-- مدیریت بنرها -->
    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div v-if="adminError" class="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
        {{ adminError }}
      </div>

      <div v-else-if="adminLoading && allBanners.length === 0" class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div v-for="i in 2" :key="i" class="h-44 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
      </div>

      <AppEmptyState
        v-else-if="allBanners.length === 0"
        icon="i-lucide-images"
        title="هنوز بنری ثبت نشده است"
        description="با افزودن اولین بنر، کاروسل صفحهٔ خانه فعال می‌شود."
      >
        <template #action>
          <WqButton icon="i-lucide-plus" @click="openCreate">
            افزودن اولین بنر
          </WqButton>
        </template>
      </AppEmptyState>

      <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <article
          v-for="banner in allBanners"
          :key="banner.id"
          class="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-950/50"
        >
          <div class="relative aspect-[16/7] w-full bg-slate-100 dark:bg-slate-800">
            <img
              :src="banner.image"
              :alt="banner.title || 'بنر'"
              class="size-full object-cover"
              :class="!banner.active ? 'opacity-60 grayscale-[35%]' : ''"
            >
            <div class="absolute start-2.5 top-2.5 flex items-center gap-1.5">
              <span
                class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-xs"
                :class="banner.active ? 'bg-emerald-600 text-white' : 'bg-slate-800/80 text-white'"
              >
                {{ banner.active ? 'فعال' : 'غیرفعال' }}
              </span>
              <span
                v-if="banner.order !== undefined"
                class="rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-xs"
              >
                ترتیب: {{ toFaDigits(banner.order) }}
              </span>
            </div>
          </div>

          <div class="flex flex-col gap-3 p-3.5">
            <div class="min-w-0">
              <h2 class="text-sm font-semibold text-slate-900 dark:text-white">
                {{ banner.title || 'بدون عنوان' }}
              </h2>
              <p class="mt-0.5 truncate text-xs text-slate-500" :dir="banner.link ? 'ltr' : 'rtl'">
                <span v-if="banner.link">لینک: {{ banner.link }}</span>
                <span v-else>بدون لینک مقصد</span>
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <WqButton
                size="sm"
                :variant="banner.active ? 'secondary' : 'primary'"
                :icon="banner.active ? 'i-lucide-eye-off' : 'i-lucide-eye'"
                @click="toggleActive(banner)"
              >
                {{ banner.active ? 'غیرفعال‌سازی' : 'فعال‌سازی' }}
              </WqButton>

              <WqButton
                size="sm"
                variant="secondary"
                icon="i-lucide-pencil-line"
                @click="openEdit(banner)"
              >
                ویرایش
              </WqButton>

              <WqButton
                size="sm"
                variant="tertiary"
                icon="i-lucide-trash-2"
                class="ms-auto text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                @click="askDelete(banner)"
              >
                حذف
              </WqButton>
            </div>
          </div>
        </article>
      </div>
    </section>

    <!-- اعلان همگانی (امکان PR #1 حفظ‌شده) -->
    <section class="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 class="mb-3 text-sm font-bold text-slate-900 dark:text-white">ارسال اعلان همگانی به کاربران فعال</h2>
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
        <WqButton
          type="button"
          class="w-fit"
          :loading="broadcasting"
          icon="i-lucide-send"
          @click="sendBroadcast"
        >
          ارسال اعلان همگانی
        </WqButton>
      </div>
    </section>

    <!-- شیت ایجاد / ویرایش -->
    <AdminBannerFormSheet
      v-model:open="formOpen"
      :banner="editingBanner"
      :saving="saving"
      @save-create="handleCreate"
      @save-update="handleUpdate"
    />

    <!-- تأیید حذف -->
    <WqConfirm
      v-model:open="deleteOpen"
      title="حذف بنر"
      :description="`آیا از حذف ${deleteTarget?.title ? `«${deleteTarget.title}»` : 'این بنر'} مطمئن هستید؟`"
      confirm-label="بله، حذف شود"
      tone="destructive"
      :loading="deleting"
      @confirm="confirmDelete"
    />
  </div>
</template>
