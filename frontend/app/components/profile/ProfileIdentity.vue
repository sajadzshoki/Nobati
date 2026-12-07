<script setup lang="ts">
/**
 * ProfileIdentity — بخش هویت صفحهٔ پروفایل.
 *
 * کارت هویت تمیز و ساده: آواتار، نام، شمارهٔ موبایل و اکشن ویرایش، بدون
 * شکل‌های تزیینی و گرادیانت‌های اضافه.
 */
import type { AppUser } from '~/types/user'
import { formatFullName, isProfileIncomplete } from '~/utils/validation'

const props = withDefaults(
  defineProps<{
    user: AppUser | null
    loading?: boolean
  }>(),
  { loading: false }
)

const fullName = computed(() => formatFullName(props.user?.firstName, props.user?.lastName))
const needsName = computed(() => !props.user || isProfileIncomplete(props.user))
</script>

<template>
  <section class="rounded-2xl border border-line bg-surface p-4 shadow-raised">
    <!-- بارگذاری -->
    <div v-if="loading" class="flex items-center gap-3.5" role="status" aria-live="polite">
      <USkeleton class="size-16 shrink-0 rounded-full" />
      <div class="flex-1 space-y-2">
        <USkeleton class="h-5 w-32 rounded" />
        <USkeleton class="h-3.5 w-24 rounded" />
      </div>
    </div>

    <div v-else class="flex items-center gap-3.5">
      <div class="relative shrink-0">
        <WqAvatar
          :name="fullName"
          :src="user?.avatarUrl ?? null"
          size="lg"
          class="size-16 text-xl"
        />
        <span
          v-if="user"
          class="absolute -bottom-0.5 start-0 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-surface"
          aria-hidden="true"
        >
          <UIcon name="i-lucide-check" class="size-3" />
        </span>
      </div>

      <div class="min-w-0 flex-1">
        <p v-if="fullName" class="t-h2 truncate text-foreground-strong">
          {{ fullName }}
        </p>
        <p v-else class="t-h2 text-foreground-muted">
          نام شما ثبت نشده
        </p>

        <p v-if="user?.phone" class="t-body-sm t-num mt-0.5 flex items-center gap-1.5 text-foreground-secondary">
          <UIcon name="i-lucide-smartphone" class="size-3.5 shrink-0 text-foreground-muted" aria-hidden="true" />
          <span dir="ltr">{{ formatPhoneFa(user.phone) }}</span>
        </p>
      </div>

      <NuxtLink
        to="/profile/edit"
        class="pressable inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl px-2.5 py-1.5 text-xs font-medium text-foreground-secondary transition-colors hover:bg-surface-muted hover:text-foreground"
        aria-label="ویرایش پروفایل"
      >
        <UIcon name="i-lucide-pencil-line" class="size-4" aria-hidden="true" />
        <span>ویرایش</span>
      </NuxtLink>
    </div>

    <!-- راهنمای تکمیل — فقط وقتی واقعاً لازم است -->
    <p
      v-if="!loading && needsName"
      class="t-body-sm mt-3 flex items-start gap-2 rounded-xl bg-primary-soft px-3 py-2 text-primary"
    >
      <UIcon name="i-lucide-info" class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>با یک بار ثبت نام، رزروها و گفتگوها شخصی‌تر و سریع‌تر می‌شوند.</span>
    </p>
  </section>
</template>
