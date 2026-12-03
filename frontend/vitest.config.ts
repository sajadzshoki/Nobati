import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

/**
 * پیکربندی مستقل vitest — بدون بوت‌کردن Nuxt (سریع، بدون بک‌اند واقعی).
 * فقط ماژول‌های خالص TypeScript (بدون composable/auto-import Nuxt) اینجا
 * تست می‌شوند؛ برای همین alias‌های زیر فقط مسیرها را حل می‌کنند، نه
 * runtime کامل Nuxt را.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.spec.ts', 'tests/integration/**/*.spec.ts'],
    testTimeout: 60_000,
    hookTimeout: 30_000
  },
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./app', import.meta.url)),
      '@': fileURLToPath(new URL('./app', import.meta.url))
    }
  }
})
