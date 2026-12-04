/**
 * مدل «ترجیح نمایش» — دو حالت روشن و تیره (`light | dark`).
 */
export type ThemePreference = 'light' | 'dark'

export interface ThemeOption {
  value: ThemePreference
  /** برچسب فارسی کوتاه */
  label: string
  /** توضیح یک‌خطی برای ردیف تنظیمات */
  description: string
  /** آیکون lucide */
  icon: string
}
