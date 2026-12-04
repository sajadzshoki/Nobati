import type { Banner, CreateBannerInput, UpdateBannerInput } from '~/types/banner'
import type { EntityId } from '~/types/common'
import { ServiceError } from '~/utils/errors'

const STORAGE_KEY = 'wq_mock_banners_v1'

/**
 * بنر اولیهٔ استاتیک نوبتی — با کلیک به صفحهٔ جستجو (`/search`) می‌رود.
 */
export const SEED_BANNERS: Banner[] = [
  {
    id: 'bnr_nobati_promo',
    image: '/images/banners/nobati-promo.png',
    title: 'نوبتت رو آنلاین و بی‌معطلی رزرو کن',
    link: '/search',
    order: 1,
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  }
]

let memoryBanners: Banner[] | null = null

export function sortBanners(list: Banner[]): Banner[] {
  return [...list].sort((a, b) => {
    const orderA = typeof a.order === 'number' && Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER
    const orderB = typeof b.order === 'number' && Number.isFinite(b.order) ? b.order : Number.MAX_SAFE_INTEGER
    if (orderA !== orderB) return orderA - orderB
    return (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
  })
}

function cloneSeed(): Banner[] {
  return SEED_BANNERS.map(b => ({ ...b }))
}

function readStore(): Banner[] {
  if (import.meta.client && typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          memoryBanners = parsed as Banner[]
          return memoryBanners
        }
      }
    }
    catch {
      // اگر localStorage خراب یا مسدود بود، به حافظهٔ موقت برگرد
    }
  }
  if (!memoryBanners) {
    memoryBanners = cloneSeed()
  }
  return memoryBanners
}

function writeStore(next: Banner[]): void {
  memoryBanners = next
  if (import.meta.client && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    }
    catch {
      // ignore quota/private-mode storage failures
    }
  }
}

export function listMockBanners(onlyActive = false): Banner[] {
  const all = readStore()
  const filtered = onlyActive ? all.filter(b => b.active) : all
  return sortBanners(filtered).map(b => ({ ...b }))
}

export function createMockBanner(input: CreateBannerInput): Banner {
  const image = input.image.trim()
  if (!image) {
    throw ServiceError.validation('تصویر بنر الزامی است.')
  }
  const now = new Date().toISOString()
  const banner: Banner = {
    id: `bnr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    image,
    active: Boolean(input.active),
    ...(input.title?.trim() ? { title: input.title.trim() } : {}),
    ...(input.link?.trim() ? { link: input.link.trim() } : {}),
    ...(typeof input.order === 'number' && Number.isFinite(input.order) ? { order: Math.trunc(input.order) } : {}),
    createdAt: now,
    updatedAt: now
  }
  writeStore([...readStore(), banner])
  return { ...banner }
}

export function updateMockBanner(id: EntityId, input: UpdateBannerInput): Banner {
  const all = readStore()
  const index = all.findIndex(b => b.id === id)
  if (index === -1) {
    throw ServiceError.notFound('بنر پیدا نشد.')
  }
  const current = all[index]!

  const nextImage = input.image !== undefined ? input.image.trim() : current.image
  if (!nextImage) {
    throw ServiceError.validation('تصویر بنر الزامی است.')
  }

  let nextTitle = current.title
  if (input.title === null) nextTitle = undefined
  else if (input.title !== undefined) nextTitle = input.title.trim() || undefined

  let nextLink = current.link
  if (input.link === null) nextLink = undefined
  else if (input.link !== undefined) nextLink = input.link.trim() || undefined

  let nextOrder = current.order
  if (input.order === null) nextOrder = undefined
  else if (input.order !== undefined) {
    nextOrder = Number.isFinite(input.order) ? Math.trunc(input.order) : undefined
  }

  const updated: Banner = {
    id: current.id,
    image: nextImage,
    active: input.active !== undefined ? Boolean(input.active) : current.active,
    ...(nextTitle ? { title: nextTitle } : {}),
    ...(nextLink ? { link: nextLink } : {}),
    ...(nextOrder !== undefined ? { order: nextOrder } : {}),
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString()
  }

  const next = [...all]
  next[index] = updated
  writeStore(next)
  return { ...updated }
}

export function deleteMockBanner(id: EntityId): void {
  const all = readStore()
  const next = all.filter(b => b.id !== id)
  if (next.length === all.length) {
    throw ServiceError.notFound('بنر پیدا نشد.')
  }
  writeStore(next)
}

export function resetMockBanners(): void {
  memoryBanners = cloneSeed()
  if (import.meta.client && typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(STORAGE_KEY)
    }
    catch {
      // ignore
    }
  }
}
