import type { ThemeOption, ThemePreference } from '~/types/theme'

/**
 * مدیر متمرکز ظاهر/تم — تنها نقطه‌ای که «ترجیح تم» خوانده/نوشته می‌شود.
 *
 *   Settings (ظاهر) ─┐
 *   AppThemeToggle  ─┤→ useThemePreference() → useColorMode() (@nuxtjs/color-mode)
 *   (هر کامپوننتی)  ─┘
 *
 * دو حالت: فقط «روشن» (`light`) و «تیره» (`dark`).
 */
export const THEME_OPTIONS: ThemeOption[] = [
  {
    value: 'light',
    label: 'روشن',
    description: 'پس‌زمینهٔ روشن و تمیز',
    icon: 'i-lucide-sun'
  },
  {
    value: 'dark',
    label: 'تیره',
    description: 'پس‌زمینهٔ زغالی تیره برای مطالعهٔ راحت‌تر',
    icon: 'i-lucide-moon'
  }
]

const STORAGE_KEY = 'wq-color-mode'

interface NuxtColorModeHelper {
  preference: string
  value: string
}

function getColorModeHelper(): NuxtColorModeHelper | undefined {
  if (!import.meta.client) return undefined
  return (window as Window & { __NUXT_COLOR_MODE__?: NuxtColorModeHelper }).__NUXT_COLOR_MODE__
}

export function useThemePreference() {
  const colorMode = useColorMode()
  const optimistic = useState<ThemePreference | null>('wq:theme-optimistic', () => null)

  /** تم مؤثر فعلی — همیشه 'light' یا 'dark'. */
  const resolved = computed<'light' | 'dark'>(() => {
    if (optimistic.value) return optimistic.value
    return colorMode.value === 'dark' ? 'dark' : 'light'
  })

  const preference = computed<ThemePreference>(() => {
    if (optimistic.value) return optimistic.value
    if (colorMode.preference === 'dark') return 'dark'
    if (colorMode.preference === 'light') return 'light'
    return resolved.value
  })

  const isDark = computed(() => resolved.value === 'dark')

  const currentOption = computed<ThemeOption>(
    () => THEME_OPTIONS.find(o => o.value === preference.value) ?? THEME_OPTIONS[0]!
  )

  function storageAvailable(): boolean {
    if (!import.meta.client) return true
    try {
      const probe = `${STORAGE_KEY}:probe`
      window.localStorage.setItem(probe, '1')
      window.localStorage.removeItem(probe)
      return true
    }
    catch {
      return false
    }
  }

  function applyDomClass(next: ThemePreference): void {
    if (!import.meta.client) return
    const root = document.documentElement
    root.classList.remove('light', 'dark')
    root.classList.add(next)
    root.style.colorScheme = next
  }

  /**
   * اعمال فوری ترجیح تم (روشن یا تیره).
   * علاوه بر به‌روزرسانی state ماژول @nuxtjs/color-mode، کلاس `.light`/`.dark`
   * روی `<html>` فوراً همگام می‌شود تا سوییچ بدون تأخیر و خطا عمل کند.
   */
  function setPreference(next: ThemePreference): boolean {
    optimistic.value = next
    colorMode.unknown = false
    colorMode.preference = next
    applyDomClass(next)

    if (import.meta.client) {
      const helper = getColorModeHelper()
      if (helper) {
        helper.preference = next
        helper.value = next
      }
      try {
        window.localStorage.setItem(STORAGE_KEY, next)
      }
      catch {
        // در حالت محدودیت storage، تغییر نشست همچنان اعمال می‌شود
      }
    }
    return storageAvailable()
  }

  /** جابه‌جایی مستقیم بین تیره و روشن. */
  function toggle(): void {
    setPreference(isDark.value ? 'light' : 'dark')
  }

  const resolvedLabel = computed(() => (isDark.value ? 'تیره' : 'روشن'))
  const label = computed(() => currentOption.value.label)

  if (import.meta.client) {
    onMounted(() => {
      const helper = getColorModeHelper()
      if (helper && colorMode.unknown && !optimistic.value) {
        const synced: ThemePreference = helper.value === 'dark' ? 'dark' : 'light'
        if (helper.preference !== 'light' && helper.preference !== 'dark') {
          setPreference(synced)
        }
        else {
          colorMode.unknown = false
          colorMode.preference = synced
          applyDomClass(synced)
        }
      }
      else if (colorMode.preference !== 'light' && colorMode.preference !== 'dark') {
        setPreference(resolved.value)
      }
    })

    watch(
      () => colorMode.preference,
      (pref) => {
        if (pref !== 'light' && pref !== 'dark') {
          setPreference(resolved.value)
        }
      }
    )
  }

  return {
    options: THEME_OPTIONS,
    preference,
    resolved,
    isDark,
    resolvedLabel,
    currentOption,
    label,
    setPreference,
    toggle,
    cycle: toggle
  }
}
