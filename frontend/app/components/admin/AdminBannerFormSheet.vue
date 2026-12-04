<script setup lang="ts">
/**
 * فرم ایجاد / ویرایش بنر در پنل ادمین.
 *
 * فیلدهای اجباری: `image` (آدرس یا آپلود تصویر) و `active` (وضعیت فعال/غیرفعال)
 * فیلدهای اختیاری: `title`، `link` و `order`
 */
import type { Banner, CreateBannerInput, UpdateBannerInput } from '~/types/banner'

const props = withDefaults(
  defineProps<{
    banner?: Banner | null
    saving?: boolean
  }>(),
  {
    banner: null,
    saving: false
  }
)

const open = defineModel<boolean>('open', { default: false })

const emit = defineEmits<{
  saveCreate: [payload: CreateBannerInput]
  saveUpdate: [id: string, payload: UpdateBannerInput]
}>()

const image = ref('')
const active = ref(true)
const title = ref('')
const link = ref('')
const orderText = ref('')
const imageError = ref<string | false>(false)
const fileError = ref<string | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)

const isEditing = computed(() => Boolean(props.banner))

const linkSuggestions = [
  { label: 'جستجو (/search)', value: '/search' },
  { label: 'نوبت‌ها (/bookings)', value: '/bookings' },
  { label: 'نشان‌شده‌ها (/saved)', value: '/saved' }
]

function syncFromBanner() {
  const b = props.banner
  image.value = b?.image ?? ''
  active.value = b ? b.active : true
  title.value = b?.title ?? ''
  link.value = b?.link ?? ''
  orderText.value = b?.order !== undefined ? String(b.order) : ''
  imageError.value = false
  fileError.value = null
}

watch(
  () => [open.value, props.banner?.id] as const,
  ([isOpen]) => {
    if (isOpen) syncFromBanner()
  },
  { immediate: true }
)

function triggerFilePick() {
  fileInput.value?.click()
}

function handleFileChange(event: Event) {
  fileError.value = null
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return

  if (!file.type.startsWith('image/')) {
    fileError.value = 'لطفاً یک فایل تصویر معتبر انتخاب کنید.'
    target.value = ''
    return
  }

  // محدودیت معقول ۲ مگابایت برای پیش‌نمایش و ذخیره‌سازی سریع
  if (file.size > 2 * 1024 * 1024) {
    fileError.value = 'حجم تصویر نباید بیشتر از ۲ مگابایت باشد.'
    target.value = ''
    return
  }

  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === 'string') {
      image.value = reader.result
      imageError.value = false
    }
  }
  reader.onerror = () => {
    fileError.value = 'خواندن فایل تصویر ناموفق بود.'
  }
  reader.readAsDataURL(file)
  target.value = ''
}

function parseOptionalOrder(raw: string): number | undefined {
  const cleaned = normalizeDigits(raw).trim()
  if (!cleaned) return undefined
  const num = Number.parseInt(cleaned, 10)
  return Number.isFinite(num) ? num : undefined
}

function submit() {
  const trimmedImage = image.value.trim()
  if (!trimmedImage) {
    imageError.value = 'تصویر بنر الزامی است (لینک تصویر یا آپلود فایل).'
    return
  }
  imageError.value = false

  const trimmedTitle = title.value.trim()
  const trimmedLink = link.value.trim()
  const parsedOrder = parseOptionalOrder(orderText.value)

  if (props.banner) {
    emit('saveUpdate', props.banner.id, {
      image: trimmedImage,
      active: active.value,
      title: trimmedTitle || null,
      link: trimmedLink || null,
      order: parsedOrder ?? null
    })
    return
  }

  emit('saveCreate', {
    image: trimmedImage,
    active: active.value,
    ...(trimmedTitle ? { title: trimmedTitle } : {}),
    ...(trimmedLink ? { link: trimmedLink } : {}),
    ...(parsedOrder !== undefined ? { order: parsedOrder } : {})
  })
}
</script>

<template>
  <WqSheet
    v-model:open="open"
    :title="isEditing ? 'ویرایش بنر' : 'افزودن بنر جدید'"
    description="فقط تصویر و وضعیت فعال/غیرفعال اجباری هستند؛ بقیهٔ فیلدها اختیاری‌اند."
  >
    <form id="admin-banner-form" class="flex flex-col gap-4 pb-2" novalidate @submit.prevent="submit">
      <!-- پیش‌نمایش زنده -->
      <div class="overflow-hidden rounded-xl border border-line bg-surface-muted">
        <div v-if="image.trim()" class="relative aspect-[16/7] w-full">
          <img
            :src="image.trim()"
            :alt="title.trim() || 'پیش‌نمایش بنر'"
            class="size-full object-cover"
          >
          <div
            v-if="title.trim()"
            class="pointer-events-none absolute inset-0 flex items-center bg-gradient-to-l from-slate-950/65 via-slate-950/20 to-transparent p-4"
          >
            <p class="max-w-[60%] text-sm font-bold text-white">{{ title.trim() }}</p>
          </div>
        </div>
        <div v-else class="flex aspect-[16/7] w-full flex-col items-center justify-center gap-1.5 text-foreground-muted">
          <UIcon name="i-lucide-image" class="size-7" />
          <span class="t-caption">پیش‌نمایش بنر اینجا نمایش داده می‌شود</span>
        </div>
      </div>

      <!-- تصویر (اجباری) -->
      <div class="flex flex-col gap-2">
        <WqInput
          v-model="image"
          label="تصویر بنر"
          required
          dir="ltr"
          placeholder="/images/banners/nobati-promo.png یا https://..."
          icon="i-lucide-image"
          :error="imageError"
          @update:model-value="imageError = false"
        />
        <div class="flex items-center gap-2">
          <input
            ref="fileInput"
            type="file"
            accept="image/*"
            class="hidden"
            @change="handleFileChange"
          >
          <WqButton
            type="button"
            variant="secondary"
            size="sm"
            icon="i-lucide-upload"
            @click="triggerFilePick"
          >
            انتخاب فایل از دستگاه
          </WqButton>
          <span v-if="fileError" class="t-caption text-error">{{ fileError }}</span>
        </div>
      </div>

      <!-- وضعیت فعال/غیرفعال (اجباری) -->
      <div class="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3">
        <div class="min-w-0">
          <p class="t-body font-medium text-foreground-strong">
            وضعیت نمایش (active)
            <span class="text-error">*</span>
          </p>
          <p class="t-caption text-foreground-secondary">
            {{ active ? 'بنر در کاروسل صفحهٔ خانه نمایش داده می‌شود.' : 'بنر مخفی است و در صفحهٔ خانه دیده نمی‌شود.' }}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          :aria-checked="active"
          class="pressable relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors"
          :class="active ? 'bg-primary' : 'bg-surface-muted border border-line-strong'"
          @click="active = !active"
        >
          <span
            class="inline-block size-5.5 rounded-full bg-white shadow-xs transition-transform"
            :class="active ? '-translate-x-5' : 'translate-x-0'"
          />
        </button>
      </div>

      <!-- عنوان (اختیاری) -->
      <WqInput
        v-model="title"
        label="عنوان بنر (اختیاری)"
        placeholder="مثلاً: تخفیف ویژه رزرو اولین نوبت"
        icon="i-lucide-type"
      />

      <!-- لینک مقصد (اختیاری) -->
      <div class="flex flex-col gap-1.5">
        <WqInput
          v-model="link"
          label="لینک مقصد (اختیاری)"
          dir="ltr"
          placeholder="/search یا https://..."
          icon="i-lucide-link"
          hint="با کلیک روی بنر به این مسیر هدایت می‌شود"
        />
        <div class="flex flex-wrap gap-1.5">
          <WqChip
            v-for="item in linkSuggestions"
            :key="item.value"
            :selected="link === item.value"
            @toggle="link = item.value"
          >
            {{ item.label }}
          </WqChip>
        </div>
      </div>

      <!-- ترتیب نمایش (اختیاری) -->
      <WqInput
        v-model="orderText"
        label="ترتیب نمایش — order (اختیاری)"
        inputmode="numeric"
        dir="ltr"
        placeholder="مثلاً: 1"
        icon="i-lucide-arrow-up-down"
        hint="عدد کوچک‌تر زودتر نمایش داده می‌شود؛ در صورت خالی‌بودن به‌صورت خودکار مرتب می‌شود"
      />
    </form>

    <template #footer>
      <div class="flex w-full items-center gap-2">
        <WqButton
          type="button"
          variant="tertiary"
          size="md"
          class="flex-1"
          :disabled="saving"
          @click="open = false"
        >
          انصراف
        </WqButton>
        <WqButton
          type="submit"
          form="admin-banner-form"
          variant="primary"
          size="md"
          class="flex-1"
          :loading="saving"
          icon="i-lucide-check"
        >
          {{ isEditing ? 'ذخیرهٔ تغییرات' : 'ایجاد بنر' }}
        </WqButton>
      </div>
    </template>
  </WqSheet>
</template>
