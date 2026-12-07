import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { assertFrontendBuildConfig, resolveDevBannerState } from '~/utils/build-guard'

describe('frontend build guard & dev/sandbox banner (U-07)', () => {
  it('aborts CAPACITOR_BUILD=1 when apiMode is mock', () => {
    expect(() =>
      assertFrontendBuildConfig({
        nodeEnv: 'production',
        capacitorBuild: '1',
        nuxtSubcommand: 'generate',
        apiMode: 'mock',
        apiBaseUrl: 'https://api.nobati.ir',
      })
    ).toThrow(/CAPACITOR_BUILD=1/)
  })

  it('aborts CAPACITOR_BUILD=1 when apiBaseUrl uses http:// or localhost without CAPACITOR_DEV_HTTP', () => {
    expect(() =>
      assertFrontendBuildConfig({
        nodeEnv: 'production',
        capacitorBuild: '1',
        nuxtSubcommand: 'generate',
        apiMode: 'api',
        apiBaseUrl: 'http://127.0.0.1:3333',
      })
    ).toThrow(/https:\/\//)
  })

  it('allows CAPACITOR_BUILD=1 with apiMode=api and https apiBaseUrl (or unset)', () => {
    expect(() =>
      assertFrontendBuildConfig({
        nodeEnv: 'production',
        capacitorBuild: '1',
        nuxtSubcommand: 'generate',
        apiMode: 'api',
        apiBaseUrl: 'https://api.nobati.ir',
      })
    ).not.toThrow()

    expect(() =>
      assertFrontendBuildConfig({
        nodeEnv: 'production',
        capacitorBuild: '1',
        nuxtSubcommand: 'generate',
        apiMode: 'api',
        apiBaseUrl: '',
      })
    ).not.toThrow()
  })

  it('aborts production nuxt build when apiMode is mock unless ALLOW_MOCK_BUILD=1', () => {
    expect(() =>
      assertFrontendBuildConfig({
        nodeEnv: 'production',
        nuxtSubcommand: 'build',
        apiMode: 'mock',
        apiBaseUrl: '',
      })
    ).toThrow(/Production build aborted/)

    expect(() =>
      assertFrontendBuildConfig({
        nodeEnv: 'production',
        allowMockBuild: '1',
        nuxtSubcommand: 'build',
        apiMode: 'mock',
        apiBaseUrl: '',
      })
    ).not.toThrow()
  })

  it('allows mock builds on Vercel Preview but keeps Vercel Production protected', () => {
    expect(() =>
      assertFrontendBuildConfig({
        nodeEnv: 'production',
        vercel: '1',
        vercelEnv: 'preview',
        nuxtSubcommand: 'build',
        apiMode: 'mock',
        apiBaseUrl: '',
      })
    ).not.toThrow()

    expect(() =>
      assertFrontendBuildConfig({
        nodeEnv: 'production',
        vercel: '1',
        vercelEnv: 'production',
        nuxtSubcommand: 'build',
        apiMode: 'mock',
        apiBaseUrl: '',
      })
    ).toThrow(/Production build aborted/)
  })

  it('does not block nuxi typecheck or nuxt prepare when apiMode is mock', () => {
    expect(() =>
      assertFrontendBuildConfig({
        nodeEnv: 'production',
        nuxtSubcommand: 'typecheck',
        apiMode: 'mock',
        apiBaseUrl: '',
      })
    ).not.toThrow()
  })

  it('shows dev/sandbox banner in mock or local-http mode and hides it in live https mode', () => {
    const mockState = resolveDevBannerState('mock', '')
    expect(mockState.visible).toBe(true)
    expect(mockState.mode).toBe('mock')

    const sandboxState = resolveDevBannerState('api', 'http://127.0.0.1:3333')
    expect(sandboxState.visible).toBe(true)
    expect(sandboxState.mode).toBe('sandbox')

    const liveState = resolveDevBannerState('api', 'https://api.nobati.ir')
    expect(liveState.visible).toBe(false)
    expect(liveState.mode).toBe('live')

    const defaultLayout = readFileSync(
      resolve(__dirname, '../../app/layouts/default.vue'),
      'utf8'
    )
    const guestLayout = readFileSync(
      resolve(__dirname, '../../app/layouts/guest.vue'),
      'utf8'
    )
    expect(defaultLayout).toContain('<AppSandboxBanner')
    expect(guestLayout).toContain('<AppSandboxBanner')
  })
})
