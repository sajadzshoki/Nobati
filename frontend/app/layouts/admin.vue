<script setup lang="ts">
import type { AdminRole } from '~/types/user'

const route = useRoute()
const { user, logout } = useAuth()
const { adminRole } = useUserMode()

async function logoutAdmin() {
  await logout()
  await navigateTo('/admin/login', { replace: true })
}

const mobileNavOpen = ref(false)

const ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'مدیر کل سیستم',
  ops_support: 'پشتیبانی و عملیات',
  finance_ops: 'عملیات مالی',
  moderator: 'ناظر محتوا'
}

const navItems = [
  { to: '/admin', label: 'داشبورد کل', icon: 'i-lucide-layout-dashboard', exact: true },
  { to: '/admin/users', label: 'کاربران', icon: 'i-lucide-users' },
  { to: '/admin/businesses', label: 'کسب‌وکارها', icon: 'i-lucide-store' },
  { to: '/admin/employees', label: 'پرسنل', icon: 'i-lucide-user-check' },
  { to: '/admin/categories', label: 'دسته‌بندی‌ها', icon: 'i-lucide-folder-tree' },
  { to: '/admin/professions', label: 'حرفه‌ها', icon: 'i-lucide-briefcase' },
  { to: '/admin/bookings', label: 'نوبت‌ها', icon: 'i-lucide-calendar-clock' },
  { to: '/admin/services', label: 'سرویس‌ها', icon: 'i-lucide-sparkles' },
  { to: '/admin/payments', label: 'پرداخت‌ها و استرداد', icon: 'i-lucide-credit-card' },
  { to: '/admin/campaigns', label: 'کمپین‌ها و سگمنت‌ها', icon: 'i-lucide-megaphone' },
  { to: '/admin/discounts', label: 'کدهای تخفیف', icon: 'i-lucide-ticket-percent' },
  { to: '/admin/packages', label: 'بسته‌ها و اعتبار', icon: 'i-lucide-package' },
  { to: '/admin/reviews', label: 'نظرات کاربران', icon: 'i-lucide-message-square-quote' },
  { to: '/admin/support', label: 'تیکت‌های پشتیبانی', icon: 'i-lucide-life-buoy' },
  { to: '/admin/banners', label: 'بنرها و اعلان همگانی', icon: 'i-lucide-image' },
  { to: '/admin/settings', label: 'تنظیمات پلتفرم', icon: 'i-lucide-sliders-horizontal' },
  { to: '/admin/reports', label: 'گزارش‌ها و خروجی CSV', icon: 'i-lucide-file-spreadsheet' },
  { to: '/admin/audit', label: 'گزارش ممیزی', icon: 'i-lucide-shield-check' }
]

function isActive(item: (typeof navItems)[number]) {
  if (item.exact) return route.path === item.to
  return route.path === item.to || route.path.startsWith(`${item.to}/`)
}

watch(
  () => route.fullPath,
  () => {
    mobileNavOpen.value = false
  }
)
</script>

<template>
  <div dir="rtl" class="min-h-dvh bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
    <!-- Top bar -->
    <header
      class="sticky top-0 z-30 flex min-h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 pt-safe backdrop-blur dark:border-slate-800 dark:bg-slate-900/95"
    >
      <div class="flex items-center gap-3">
        <button
          type="button"
          class="inline-flex size-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 lg:hidden dark:border-slate-700 dark:text-slate-200"
          aria-label="باز کردن منوی مدیریت"
          @click="mobileNavOpen = !mobileNavOpen"
        >
          <Icon name="i-lucide-menu" class="size-5" />
        </button>
        <NuxtLink to="/admin" class="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
          <span
            class="inline-flex size-8 items-center justify-center rounded-xl bg-teal-600 text-white"
          >
            <Icon name="i-lucide-shield" class="size-4" />
          </span>
          <span class="text-sm sm:text-base">پنل مدیریت نوبتی</span>
        </NuxtLink>
        <span
          v-if="adminRole"
          class="hidden rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-700 sm:inline-block dark:bg-teal-950/60 dark:text-teal-300"
        >
          {{ ROLE_LABELS[adminRole] }}
        </span>
      </div>

      <div class="flex items-center gap-2">
        <span class="hidden text-xs text-slate-500 sm:inline">
          {{ user?.firstName }} {{ user?.lastName }}
        </span>
        <NuxtLink
          to="/profile"
          class="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Icon name="i-lucide-arrow-right" class="size-3.5" />
          <span>بازگشت به اپ</span>
        </NuxtLink>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50 dark:border-rose-900/50 dark:text-rose-300 dark:hover:bg-rose-950/40"
          @click="logoutAdmin"
        >
          <Icon name="i-lucide-log-out" class="size-3.5" />
          <span>خروج</span>
        </button>
      </div>
    </header>

    <div class="mx-auto flex max-w-7xl">
      <!-- Desktop Sidebar -->
      <aside
        class="hidden w-60 shrink-0 border-l border-slate-200 bg-white p-3 lg:block dark:border-slate-800 dark:bg-slate-900"
      >
        <nav class="sticky top-18 space-y-1">
          <NuxtLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            :class="[
              'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition',
              isActive(item)
                ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            ]"
          >
            <Icon :name="item.icon" class="size-4 shrink-0" />
            <span>{{ item.label }}</span>
          </NuxtLink>
        </nav>
      </aside>

      <!-- Mobile Drawer -->
      <div
        v-if="mobileNavOpen"
        class="fixed inset-0 z-40 flex lg:hidden"
      >
        <div class="fixed inset-0 bg-slate-950/50" @click="mobileNavOpen = false" />
        <aside
          class="relative z-10 w-64 bg-white p-4 shadow-xl dark:bg-slate-900"
        >
          <div class="mb-4 flex items-center justify-between">
            <span class="text-sm font-bold">بخش‌های مدیریت</span>
            <button
              type="button"
              class="rounded-lg p-1 text-slate-500"
              @click="mobileNavOpen = false"
            >
              <Icon name="i-lucide-x" class="size-4" />
            </button>
          </div>
          <nav class="space-y-1">
            <NuxtLink
              v-for="item in navItems"
              :key="item.to"
              :to="item.to"
              :class="[
                'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                isActive(item)
                  ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              ]"
            >
              <Icon :name="item.icon" class="size-4 shrink-0" />
              <span>{{ item.label }}</span>
            </NuxtLink>
          </nav>
        </aside>
      </div>

      <!-- Content -->
      <main class="min-w-0 flex-1 p-4 sm:p-6">
        <slot />
      </main>
    </div>
  </div>
</template>
