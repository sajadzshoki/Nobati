import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

function readAppFile(rel: string): string {
  return readFileSync(resolve(process.cwd(), 'app', rel), 'utf8')
}

describe('Profile page redesign contracts', () => {
  it('removes membership date and renders quick stats, personal info, and settings cleanly', () => {
    const profilePage = readAppFile('pages/profile/index.vue')
    const statsStrip = readAppFile('components/profile/ProfileStatsStrip.vue')
    const identity = readAppFile('components/profile/ProfileIdentity.vue')

    // No membership date anywhere
    expect(profilePage).not.toContain('memberSince')
    expect(profilePage).not.toContain('عضویت از')
    expect(profilePage).not.toContain('createdAt')

    // Quick stats strip
    expect(profilePage).toContain('<ProfileStatsStrip')
    expect(statsStrip).toContain('نوبت‌های رزرو شده')
    expect(statsStrip).toContain('امتیاز شما')
    expect(statsStrip).toContain('نوبت‌های گذشته')

    // Profile identity edit action & clean card
    expect(identity).toContain('/profile/edit')
    expect(identity).toContain('ویرایش')

    // Personal info & Settings rows
    expect(profilePage).toContain('اطلاعات شخصی')
    expect(profilePage).toContain('شمارهٔ موبایل')
    expect(profilePage).toContain('/profile/edit')
    expect(profilePage).toContain('/invites')
    expect(profilePage).toContain('/settings')
    expect(profilePage).toContain('/notifications')
    expect(profilePage).toContain('/support')
    expect(profilePage).toContain('وضعیت حساب')

    // Preserved existing functionality (mode switch, admin, logout)
    expect(profilePage).toContain('canSwitchMode')
    expect(profilePage).toContain('hasAdminAccess')
    expect(profilePage).toContain('askLogout')
  })
})
