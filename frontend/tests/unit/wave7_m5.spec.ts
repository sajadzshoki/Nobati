import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { pushSystemBackListener, systemBackDepth } from '~/services/native/system-back'

const FRONTEND_ROOT = path.resolve(import.meta.dirname, '../..')

describe('Wave 7 M5 — Android hardening, security headers & back stack', () => {
  it('system-back registers/cleans up LIFO listeners and avoids @vite-ignore dynamic import', () => {
    const src = fs.readFileSync(path.join(FRONTEND_ROOT, 'app/services/native/system-back.ts'), 'utf8')
    expect(src).not.toContain('@vite-ignore')
    expect(src).toContain("import('@capacitor/app')")

    const before = systemBackDepth()
    const off1 = pushSystemBackListener(() => {})
    const off2 = pushSystemBackListener(() => {})
    expect(systemBackDepth()).toBe(before + 2)
    off2()
    off1()
    expect(systemBackDepth()).toBe(before)
  })

  it('AndroidManifest.xml, build.gradle & proguard-rules enforce release hardening', () => {
    const manifest = fs.readFileSync(
      path.join(FRONTEND_ROOT, 'android/app/src/main/AndroidManifest.xml'),
      'utf8'
    )
    expect(manifest).toContain('android:allowBackup="false"')
    expect(manifest).toContain('android:usesCleartextTraffic="false"')
    expect(manifest).toContain('android:permission.ACCESS_COARSE_LOCATION'.replace('android:permission.', 'android.permission.'))
    expect(manifest).toContain('android:host="payments"')
    expect(manifest).toContain('android:pathPrefix="/return"')

    const gradle = fs.readFileSync(path.join(FRONTEND_ROOT, 'android/app/build.gradle'), 'utf8')
    expect(gradle).toContain('minifyEnabled true')
    expect(gradle).toContain('shrinkResources true')
    expect(gradle).toContain('NOBATI_KEYSTORE_PATH')

    const proguard = fs.readFileSync(path.join(FRONTEND_ROOT, 'android/app/proguard-rules.pro'), 'utf8')
    expect(proguard).toContain('com.getcapacitor.**')
  })

  it('nuxt.config.ts defines baseline SSR security headers', () => {
    const nuxtCfg = fs.readFileSync(path.join(FRONTEND_ROOT, 'nuxt.config.ts'), 'utf8')
    expect(nuxtCfg).toContain('X-Content-Type-Options')
    expect(nuxtCfg).toContain('Referrer-Policy')
    expect(nuxtCfg).toContain('X-Frame-Options')
    expect(nuxtCfg).toContain("frame-ancestors 'none'")
  })
})
