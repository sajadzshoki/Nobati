import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

describe('ApiTokenStore storage policy', () => {
  const source = readFileSync(
    join(process.cwd(), 'app/services/api/token-store.ts'),
    'utf8'
  )

  it('never uses localStorage or sessionStorage', () => {
    expect(source).not.toMatch(/\blocalStorage\b/)
    expect(source).not.toMatch(/\bsessionStorage\b/)
  })

  it('uses secure storage on native and strips raw accessToken on web', () => {
    expect(source).toContain('capacitor-secure-storage-plugin')
    expect(source).toContain('useCookie')
    expect(source).toContain("accessToken: ''")
    expect(source).not.toContain('@capacitor/preferences')
  })
})
