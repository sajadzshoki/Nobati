/**
 * گارد مرکزی مسیرها — meta-driven (app/types/page-meta.ts):
 *
 *   /admin/login         ورود اختصاصی پنل مدیریت (مهمان یا غیرادمین مجاز؛ ادمین واردشده → /admin)
 *   access: 'guest'      فقط مهمان‌ها (ورود/OTP اپ)؛ کاربر واردشده → فرود حالت فعلی
 *   access: 'auth'       فقط واردشده‌ها؛ مهمان → /login?redirect=…
 *   capability           نیازمند قابلیت business/employee/admin؛
 *                        مهمانِ مسیرهای ادمین → /admin/login، مهمانِ سایر مسیرها → /login
 *
 * قابلیت‌های کاربر فقط از session گرفته می‌شود — نه مسیر مخفی‌شده در UI.
 */
export default defineNuxtRouteMiddleware((to) => {
  const { isAuthenticated, isSystemAdmin } = useAuth()
  const { availableModes, currentMode, isAdmin } = useUserMode()

  const effectiveAdmin = isAdmin.value || isSystemAdmin.value

  // ── ورود اختصاصی پنل مدیریت سیستم ──
  if (to.path === '/admin/login') {
    if (isAuthenticated.value && effectiveAdmin) {
      const target =
        typeof to.query.redirect === 'string' && to.query.redirect.startsWith('/admin')
          ? to.query.redirect
          : '/admin'
      return navigateTo(target)
    }
    return
  }

  const access = to.meta.access ?? 'public'
  const capability = to.meta.capability
  const requiresAdmin = capability === 'admin' || to.meta.admin === true
  const isAdminRoute = requiresAdmin || to.path === '/admin' || to.path.startsWith('/admin/')

  // ── مهمان در مسیر احرازشده/قابلیتی ──
  if ((access === 'auth' || capability || requiresAdmin) && !isAuthenticated.value) {
    return navigateTo({
      path: isAdminRoute ? '/admin/login' : '/login',
      query: { redirect: to.fullPath }
    })
  }

  // ── کاربر واردشده روی مسیر مهمان ──
  if (access === 'guest' && isAuthenticated.value) {
    const target = (to.query.redirect as string) || MODE_LANDING[currentMode.value]
    return navigateTo(target)
  }

  // ── دسترسی قابلیتی پنل مدیریت ──
  if (requiresAdmin) {
    if (!effectiveAdmin) {
      if (import.meta.client) {
        useAppToast().error('این حساب دسترسی مدیر سیستم ندارد؛ با شماره مدیر وارد شوید.')
      }
      return navigateTo({
        path: '/admin/login',
        query: { redirect: to.fullPath }
      })
    }
    return
  }

  if (capability && !availableModes.value.includes(capability)) {
    if (import.meta.client) {
      useAppToast().error('این بخش برای حساب شما فعال نیست.')
    }
    return navigateTo(MODE_LANDING[currentMode.value])
  }
})
