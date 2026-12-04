<script setup lang="ts">
import type { Review } from '~/types/review'

/**
 * صفحهٔ جزئیات کسب‌وکار — تجربهٔ کامل اطلاعات + رزرو + نظرات.
 */
definePageMeta({ access: 'public', tabbar: false })

const route = useRoute()
const businessId = computed(() => route.params.id as string)
const toast = useAppToast()
const services = useServices()
const { isAuthenticated } = useAuth()

const reviews = ref<Review[]>([])
const loadingReviews = ref(false)
const newRating = ref<1 | 2 | 3 | 4 | 5>(5)
const newComment = ref('')
const submittingReview = ref(false)

async function loadReviews() {
  if (!businessId.value) return
  loadingReviews.value = true
  try {
    reviews.value = await services.reviews.listForBusiness(businessId.value)
  } catch {
    reviews.value = []
  } finally {
    loadingReviews.value = false
  }
}

async function submitReview() {
  if (!businessId.value || newComment.value.trim().length < 3) {
    toast.warning('متن نظر حداقل ۳ کاراکتر باشد.')
    return
  }
  submittingReview.value = true
  try {
    await services.reviews.createForBusiness(businessId.value, {
      rating: newRating.value,
      comment: newComment.value.trim()
    })
    newComment.value = ''
    toast.success('نظر شما ثبت شد و پس از تایید ناظر نمایش داده می‌شود.')
  } catch (err) {
    toast.error(toServiceError(err).message || 'خطا در ثبت نظر')
  } finally {
    submittingReview.value = false
  }
}

const {
  business,
  category,
  services: businessServices,
  employees,
  distance,
  loading,
  error,
  hasServices,
  hasEmployees,
  hasGallery,
  load,
  refreshDistance
} = useBusinessDetails(businessId)

const { trackView } = useRecentlyViewed()

// عنوان صفحه (قبل از await تا کانتکست Nuxt/Unhead حفظ شود)
useHead({
  title: computed(() => business.value?.name ?? 'کسب‌وکار')
})

// ثبت مشاهده
onMounted(() => {
  if (businessId.value) trackView(businessId.value)
  void loadReviews()
  void refreshDistance()
})

// بارگذاری داده‌ها
await load()
// انتقال به جریان رزرو
function bookService(serviceId: string) {
  if (!business.value) return
  navigateTo({
    path: '/booking',
    query: { business: business.value.id, service: serviceId }
  })
}

function bookGeneral() {
  if (!business.value) return
  navigateTo({
    path: '/booking',
    query: { business: business.value.id }
  })
}

// Share
async function share() {
  if (!business.value) return
  if (navigator.share) {
    try {
      await navigator.share({
        title: business.value.name,
        text: business.value.description,
        url: window.location.href
      })
    }
    catch {
      // انصراف کاربر یا خطای سرویس
    }
  }
  else {
    // جایگزین: کپی در کلیپ‌بورد
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.success('لینک کپی شد.')
    }
    catch {
      toast.neutral('اشتراک‌گذاری در این مرورگر پشتیبانی نمی‌شود.')
    }
  }
}
</script>

<template>
  <div class="pb-4">
    <AppBackHeader title="جزئیات کسب‌وکار" to="/" />

    <!-- بارگذاری -->
    <div v-if="loading" class="flex flex-col gap-4">
      <USkeleton class="aspect-[16/10] w-full rounded-xl" />
      <USkeleton class="h-7 w-3/4 rounded" />
      <USkeleton class="h-4 w-1/2 rounded" />
      <USkeleton class="h-20 w-full rounded-xl" />
      <USkeleton class="h-32 w-full rounded-xl" />
    </div>

    <!-- خطا -->
    <div v-else-if="error" class="flex flex-col items-center gap-4 px-6 py-12 text-center">
      <UIcon name="i-lucide-alert-circle" class="size-12 text-error" />
      <p class="t-h3 text-foreground">خطا در دریافت اطلاعات</p>
      <WqButton variant="secondary" icon="i-lucide-rotate-ccw" @click="load">
        تلاش مجدد
      </WqButton>
    </div>

    <!-- پیدا نشد -->
    <div v-else-if="!business" class="flex flex-col items-center gap-4 px-6 py-12 text-center">
      <UIcon name="i-lucide-store" class="size-12 text-foreground-muted" />
      <p class="t-h3 text-foreground-secondary">کسب‌وکار یافت نشد</p>
      <WqButton variant="tertiary" icon="i-lucide-arrow-right" @click="navigateTo('/')">
        بازگشت به خانه
      </WqButton>
    </div>

    <!-- محتوا -->
    <div v-else>
      <!-- گالری -->
      <BusinessGallery
        v-if="hasGallery"
        :cover-image-url="business.coverImageUrl"
        :gallery="business.gallery"
        :business-name="business.name"
      />

      <!-- اطلاعات سربرگ -->
      <div class="mt-4 flex flex-col gap-3">
        <!-- عنوان + نشان‌کردن/اشتراک -->
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <h1 class="t-h1 text-foreground-strong">{{ business.name }}</h1>
            <p v-if="category" class="t-body-sm mt-1 text-foreground-secondary">
              <UIcon :name="category.icon" class="me-1 size-4 inline-block" />
              {{ category.name }}
            </p>
          </div>
          <div class="flex shrink-0 items-center gap-2">
            <!-- نشان‌کردن — همان کامپوننت/state مشترک با صفحهٔ نشان‌شده‌ها -->
            <BusinessSaveToggle
              :business-id="business.id"
              :business="business"
              with-label
            />
            <WqIconButton
              icon="i-lucide-share-2"
              label="اشتراک‌گذاری"
              @click="share"
            />
          </div>
        </div>

        <!-- امتیاز + متادیتا -->
        <div class="flex flex-wrap items-center gap-3">
          <WqRating
            v-if="business.rating.count > 0"
            :value="business.rating.average"
            :count="business.rating.count"
          />
          <UBadge v-if="business.isVerified" color="primary" variant="soft" size="sm">
            <UIcon name="i-lucide-circle-check" class="me-1 size-3" />
            تأییدشده
          </UBadge>
          <span v-if="distance !== null" class="t-body-sm flex items-center gap-1 text-foreground-muted">
            <UIcon name="i-lucide-navigation" class="size-3.5" />
            {{ toFaDigits(distance.toFixed(1)) }} کیلومتر
          </span>
        </div>

        <!-- تلفن -->
        <WqMetaRow
          v-if="business.phone"
          icon="i-lucide-phone"
          label="تلفن"
          :value="formatPhoneFa(business.phone)"
        />
      </div>

      <!-- درباره کسب‌وکار -->
      <section v-if="business.description" class="mt-6">
        <h2 class="t-section mb-3 text-foreground-strong">درباره</h2>
        <BusinessAbout :description="business.description" />
      </section>

      <!-- خدمت‌ها -->
      <section v-if="hasServices" class="mt-6">
        <h2 class="t-section mb-3 text-foreground-strong">خدمات</h2>
        <BusinessServiceList
          :services="businessServices"
          :business-id="business.id"
          @book="bookService"
        />
      </section>

      <!-- پرسنل -->
      <section v-if="hasEmployees" class="mt-6">
        <h2 class="t-section mb-3 text-foreground-strong">تیم ما</h2>
        <BusinessEmployeeList :employees="employees" />
      </section>

      <!-- موقعیت -->
      <section class="mt-6">
        <h2 class="t-section mb-3 text-foreground-strong">موقعیت</h2>
        <BusinessLocation
          :address="business.address"
          :distance-km="distance"
        />
      </section>

      <!-- امتیاز و نظرات -->
      <section class="mt-6">
        <h2 class="t-section mb-3 text-foreground-strong">امتیاز و نظرات</h2>
        <div v-if="business.rating.count > 0" class="mb-4 rounded-xl border border-line bg-surface p-4">
          <BusinessRatingSummary :rating="business.rating" />
        </div>

        <!-- فرم ثبت نظر برای کاربر واردشده -->
        <div v-if="isAuthenticated" class="mb-4 rounded-xl border border-line bg-surface p-4">
          <h3 class="t-body font-semibold text-foreground-strong">ثبت نظر شما</h3>
          <div class="mt-2 flex items-center gap-1">
            <button
              v-for="star in ([1, 2, 3, 4, 5] as const)"
              :key="star"
              type="button"
              class="rounded-lg p-1"
              :aria-label="`امتیاز ${star}`"
              @click="newRating = star"
            >
              <UIcon
                name="i-lucide-star"
                :class="['size-5', star <= newRating ? 'text-amber-500' : 'text-foreground-muted/40']"
              />
            </button>
          </div>
          <textarea
            v-model="newComment"
            rows="2"
            placeholder="تجربهٔ خود را از این کسب‌وکار بنویسید..."
            class="mt-2 w-full rounded-xl border border-line bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
          />
          <WqButton
            variant="secondary"
            size="sm"
            class="mt-2"
            :loading="submittingReview"
            @click="submitReview"
          >
            ارسال نظر
          </WqButton>
        </div>

        <!-- فهرست نظرات تاییدشده -->
        <div v-if="loadingReviews" class="flex flex-col gap-2">
          <USkeleton class="h-16 w-full rounded-xl" />
        </div>
        <p v-else-if="reviews.length === 0" class="t-body-sm text-foreground-muted">
          هنوز نظری تایید و ثبت نشده است.
        </p>
        <div v-else class="flex flex-col gap-3">
          <div
            v-for="rev in reviews"
            :key="rev.id"
            class="rounded-xl border border-line bg-surface p-3"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="t-body-sm font-semibold text-foreground-strong">
                {{ rev.authorName || 'کاربر نوبتی' }}
              </span>
              <span class="text-xs font-medium text-amber-600">
                ★ {{ toFaDigits(rev.rating) }}
              </span>
            </div>
            <p class="t-body-sm mt-1 text-foreground-secondary">
              {{ rev.comment || rev.text }}
            </p>
          </div>
        </div>
      </section>
    </div>

    <!-- دکمهٔ رزرو (چسبنده) -->
    <AppStickyAction v-if="business && !loading && !error">
      <WqButton
        variant="primary"
        size="lg"
        icon="i-lucide-calendar-plus"
        block
        @click="bookGeneral"
      >
        رزرو نوبت
      </WqButton>
    </AppStickyAction>
  </div>
</template>
