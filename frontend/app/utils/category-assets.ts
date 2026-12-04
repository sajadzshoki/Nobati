import type { BusinessCategory } from '~/types/business'

/**
 * نقشهٔ مرکزی تصاویر سه‌بعدی دسته‌بندی‌ها (PNG شفاف با پس‌زمینهٔ آلفا).
 * پشتیبانی از slugهای فرانت‌اند، بک‌اند و شناسهٔ دسته‌ها تا در تمام صفحات
 * (خانه، جستجو و...) بدون تکرار منطق استفاده شود.
 */
export const CATEGORY_IMAGE_BY_SLUG: Record<string, string> = {
  beauty: '/images/categories/beauty.png',
  barber: '/images/categories/barber.png',
  health: '/images/categories/medical.png',
  medical: '/images/categories/medical.png',
  sport: '/images/categories/fitness.png',
  fitness: '/images/categories/fitness.png',
  auto: '/images/categories/automotive.png',
  automotive: '/images/categories/automotive.png',
  education: '/images/categories/education.png',
  consulting: '/images/categories/consulting.png',
  consult: '/images/categories/consulting.png',
  photo: '/images/categories/photography.png',
  photography: '/images/categories/photography.png',
  home: '/images/categories/home.png',
  pets: '/images/categories/pets.png'
}

const CATEGORY_IMAGE_BY_ID: Record<string, string> = {
  cat_beauty: '/images/categories/beauty.png',
  cat_barber: '/images/categories/barber.png',
  cat_health: '/images/categories/medical.png',
  cat_sport: '/images/categories/fitness.png',
  cat_auto: '/images/categories/automotive.png',
  cat_education: '/images/categories/education.png',
  cat_consult: '/images/categories/consulting.png',
  cat_photo: '/images/categories/photography.png',
  cat_home: '/images/categories/home.png',
  cat_pets: '/images/categories/pets.png'
}

export function getCategoryImage(
  category?: Pick<BusinessCategory, 'id' | 'slug'> | string | null
): string | null {
  if (!category) return null
  if (typeof category === 'string') {
    const key = category.trim().toLowerCase()
    return CATEGORY_IMAGE_BY_SLUG[key] ?? CATEGORY_IMAGE_BY_ID[key] ?? null
  }
  const slugKey = category.slug?.trim().toLowerCase()
  if (slugKey && CATEGORY_IMAGE_BY_SLUG[slugKey]) {
    return CATEGORY_IMAGE_BY_SLUG[slugKey]
  }
  const idKey = category.id?.trim().toLowerCase()
  if (idKey && CATEGORY_IMAGE_BY_ID[idKey]) {
    return CATEGORY_IMAGE_BY_ID[idKey]
  }
  return null
}
