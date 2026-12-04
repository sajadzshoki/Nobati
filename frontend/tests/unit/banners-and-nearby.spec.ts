import { beforeEach, describe, expect, it } from 'vitest'
import {
  SEED_BANNERS,
  createMockBanner,
  deleteMockBanner,
  listMockBanners,
  resetMockBanners,
  updateMockBanner
} from '../../app/services/mocks/banner-state'
import { MOCK_BUSINESSES } from '../../app/services/mocks/businesses'

describe('mock banner state', () => {
  beforeEach(() => {
    resetMockBanners()
  })

  it('seeds the static Nobati promo banner linking to /search', () => {
    const active = listMockBanners(true)
    expect(active).toHaveLength(1)
    expect(active[0]).toMatchObject({
      id: SEED_BANNERS[0]!.id,
      image: '/images/banners/nobati-promo.png',
      link: '/search',
      active: true
    })
  })

  it('allows creating a banner with only required image and active fields', () => {
    const created = createMockBanner({
      image: 'https://example.com/banner.jpg',
      active: true
    })
    expect(created.image).toBe('https://example.com/banner.jpg')
    expect(created.active).toBe(true)
    expect(created.title).toBeUndefined()
    expect(created.link).toBeUndefined()
    expect(created.order).toBeUndefined()
  })

  it('rejects empty image', () => {
    expect(() => createMockBanner({ image: '   ', active: true })).toThrow()
  })

  it('sorts by optional order ascending and filters inactive banners for public carousel', () => {
    const first = createMockBanner({
      image: 'https://example.com/first.jpg',
      active: true,
      order: 0,
      title: 'اول'
    })
    const hidden = createMockBanner({
      image: 'https://example.com/hidden.jpg',
      active: false,
      order: 0
    })

    const activeList = listMockBanners(true)
    expect(activeList.map(b => b.id)).toEqual([first.id, SEED_BANNERS[0]!.id])
    expect(activeList.some(b => b.id === hidden.id)).toBe(false)

    const allList = listMockBanners(false)
    expect(allList.some(b => b.id === hidden.id)).toBe(true)
  })

  it('updates, clears optional fields, and deletes a banner', () => {
    const created = createMockBanner({
      image: 'https://example.com/a.jpg',
      active: true,
      title: 'عنوان موقت',
      link: '/search',
      order: 2
    })

    const updated = updateMockBanner(created.id, {
      active: false,
      title: null,
      link: null,
      order: null
    })

    expect(updated.active).toBe(false)
    expect(updated.title).toBeUndefined()
    expect(updated.link).toBeUndefined()
    expect(updated.order).toBeUndefined()

    deleteMockBanner(created.id)
    expect(listMockBanners(false).some(b => b.id === created.id)).toBe(false)
  })
})

describe('mock businesses geo coordinates', () => {
  it('provides valid geo coordinates on all active mock businesses for nearby map', () => {
    const active = MOCK_BUSINESSES.filter(b => b.status === 'active')
    expect(active.length).toBeGreaterThan(0)
    for (const biz of active) {
      expect(biz.address.geo).toBeDefined()
      expect(Number.isFinite(biz.address.geo!.lat)).toBe(true)
      expect(Number.isFinite(biz.address.geo!.lng)).toBe(true)
    }
  })
})
