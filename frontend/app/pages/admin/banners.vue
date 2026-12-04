<script setup lang="ts">
/**
 * مدیریت بنرهای صفحهٔ خانه — پنل ادمین.
 *
 * امکان افزودن، ویرایش، تغییر وضعیت فعال/غیرفعال و حذف بنرها.
 * فیلدهای اجباری: `image` و `active` | فیلدهای اختیاری: `title`، `link` و `order`.
 */
import type { Banner, CreateBannerInput, UpdateBannerInput } from '~/types/banner'

definePageMeta({ access: 'auth', admin: true, tabbar: false })
useHead({ title: 'مدیریت بنرها | پنل ادمین' })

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
</script>

<template>
  <div class="pb-8">
    <AppBackHeader
      title="مدیریت بنرها"
      :subtitle="`${toFaDigits(activeCount)} فعال از ${toFaDigits(allBanners.length)} بنر`"
      to="/admin"
    >
      <template #actions>
        <WqButton size="sm" icon="i-lucide-plus" @click="openCreate">
          بنر جدید
        </WqButton>
      </template>
    </AppBackHeader>

    <!-- نوار راهنما -->
    <div class="mb-4 flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3">
      <div class="min-w-0">
        <p class="t-body-sm font-medium text-foreground-strong">کاروسل زیر دسته‌بندی‌های خانه</p>
        <p class="t-caption text-foreground-secondary">
          تنها بنرهای فعال، به ترتیب «order» در صفحهٔ خانه نمایش داده می‌شوند.
        </p>
      </div>
      <NuxtLink
        to="/"
        class="pressable inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface-muted px-2.5 py-1.5 text-xs font-medium text-primary hover:border-primary/40"
      >
        <span>مشاهده خانه</span>
        <UIcon name="i-lucide-external-link" class="size-3.5" />
      </NuxtLink>
    </div>

    <!-- خطا -->
    <AppErrorState
      v-if="adminError"
      title="فهرست بنرها بارگذاری نشد"
      :description="adminError"
      retryable
      @retry="loadAll()"
    />

    <!-- اسکلت -->
    <div v-else-if="adminLoading && allBanners.length === 0" class="flex flex-col gap-3">
      <div v-for="i in 2" :key="i" class="h-44 animate-pulse rounded-2xl bg-surface-muted" />
    </div>

    <!-- حالت خالی -->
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

    <!-- فهرست بنرها -->
    <div v-else class="flex flex-col gap-3">
      <article
        v-for="banner in allBanners"
        :key="banner.id"
        class="overflow-hidden rounded-2xl border border-line bg-surface shadow-xs"
      >
        <!-- تصویر بنر -->
        <div class="relative aspect-[16/7] w-full bg-surface-muted">
          <img
            :src="banner.image"
            :alt="banner.title || 'بنر'"
            class="size-full object-cover"
            :class="!banner.active ? 'opacity-60 grayscale-[35%]' : ''"
          >
          <div class="absolute start-2.5 top-2.5 flex items-center gap-1.5">
            <span
              class="rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-xs"
              :class="banner.active ? 'bg-success text-white' : 'bg-slate-800/80 text-white'"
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

        <!-- جزئیات و اکشن‌ها -->
        <div class="flex flex-col gap-3 p-3.5">
          <div class="min-w-0">
            <h2 class="t-body font-semibold text-foreground-strong">
              {{ banner.title || 'بدون عنوان' }}
            </h2>
            <p class="t-caption mt-0.5 truncate text-foreground-secondary" :dir="banner.link ? 'ltr' : 'rtl'">
              <span v-if="banner.link">لینک: {{ banner.link }}</span>
              <span v-else>بدون لینک مقصد</span>
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 border-t border-line-subtle pt-3">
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
              class="ms-auto text-error hover:bg-error-soft"
              @click="askDelete(banner)"
            >
              حذف
            </WqButton>
          </div>
        </div>
      </article>
    </div>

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
