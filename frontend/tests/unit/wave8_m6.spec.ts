import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { bookingCancelBlock, bookingCancelBlockLabel } from '~/config/booking-policy'

const FRONTEND_ROOT = path.resolve(import.meta.dirname, '../..')
const REPO_ROOT = path.resolve(FRONTEND_ROOT, '..')

describe('Wave 8 M6 — Dynamic policy, hygiene, accessibility & reports', () => {
  it('bookingCancelBlock respects per-business cancelMinMinutesBeforeStart', () => {
    const now = Date.UTC(2026, 11, 3, 10, 0, 0)
    // 3 hours until start (180 minutes)
    const startIso = new Date(now + 180 * 60_000).toISOString()

    // With default 120-min window -> allowed
    expect(bookingCancelBlock({ status: 'confirmed', start: startIso }, now)).toBeNull()

    // With business-specific 360-min (6-hour) window -> blocked as 'window'
    expect(
      bookingCancelBlock(
        { status: 'confirmed', start: startIso, cancelMinMinutesBeforeStart: 360 },
        now
      )
    ).toBe('window')
    expect(bookingCancelBlockLabel('window', 360)).toContain('۶ ساعت')
  })

  it('nuxt.config.ts removes user-scalable=no and AppHeader passes avatarUrl', () => {
    const nuxtCfg = fs.readFileSync(path.join(FRONTEND_ROOT, 'nuxt.config.ts'), 'utf8')
    expect(nuxtCfg).not.toContain('user-scalable=no')
    expect(nuxtCfg).toContain('viewport-fit=cover')

    const header = fs.readFileSync(
      path.join(FRONTEND_ROOT, 'app/components/app/AppHeader.vue'),
      'utf8'
    )
    expect(header).toContain(':src="user.avatarUrl ?? undefined"')
  })

  it('reschedule.vue replaces history entry and useRecentlyViewed persists to localStorage', () => {
    const reschedule = fs.readFileSync(
      path.join(FRONTEND_ROOT, 'app/pages/bookings/[id]/reschedule.vue'),
      'utf8'
    )
    expect(reschedule).toContain('{ replace: true }')

    const recentlyViewed = fs.readFileSync(
      path.join(FRONTEND_ROOT, 'app/composables/useRecentlyViewed.ts'),
      'utf8'
    )
    expect(recentlyViewed).toContain('localStorage.getItem')
    expect(recentlyViewed).toContain('localStorage.setItem')
  })

  it('Admin reports route, layout nav, deployment docs, .nvmrc, and Android package hygiene are in place', () => {
    expect(fs.existsSync(path.join(FRONTEND_ROOT, 'app/pages/admin/reports/index.vue'))).toBe(true)
    const adminLayout = fs.readFileSync(path.join(FRONTEND_ROOT, 'app/layouts/admin.vue'), 'utf8')
    expect(adminLayout).toContain('/admin/reports')

    expect(fs.existsSync(path.join(REPO_ROOT, '.nvmrc'))).toBe(true)
    expect(fs.existsSync(path.join(REPO_ROOT, 'docs/DEPLOYMENT.md'))).toBe(true)
    expect(
      fs.existsSync(
        path.join(FRONTEND_ROOT, 'android/app/src/main/java/app/nobati/mobile/MainActivity.java')
      )
    ).toBe(true)
    expect(
      fs.existsSync(
        path.join(FRONTEND_ROOT, 'android/app/src/main/java/app/vaqtino/mobile/MainActivity.java')
      )
    ).toBe(false)
  })
})
