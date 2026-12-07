// nobati — Nuxt configuration (Phase 0)
// Mobile-first, Persian-first, RTL-first. Frontend-only for now; backend (AdonisJS)
// will be attached later through the services abstraction layer (app/services).
import { assertFrontendBuildConfig } from './app/utils/build-guard'

const apiMode = process.env.NUXT_PUBLIC_API_MODE || 'mock'
const apiBaseUrl = process.env.NUXT_PUBLIC_API_BASE_URL || ''
const nuxtSubcommand = process.argv.find(arg =>
  ['build', 'generate', 'dev', 'prepare', 'typecheck', 'preview'].includes(arg)
)

assertFrontendBuildConfig({
  nodeEnv: process.env.NODE_ENV,
  capacitorBuild: process.env.CAPACITOR_BUILD,
  capacitorDevHttp: process.env.CAPACITOR_DEV_HTTP,
  allowMockBuild: process.env.ALLOW_MOCK_BUILD,
  vercel: process.env.VERCEL,
  vercelEnv: process.env.VERCEL_ENV,
  nuxtSubcommand,
  apiMode,
  apiBaseUrl,
})

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',

  modules: ['@nuxt/ui', '@nuxt/eslint'],

  css: ['~/assets/css/main.css'],

  devtools: { enabled: true },

  typescript: {
    strict: true,
    typeCheck: true
  },

  // Domain types and other named exports in these folders are auto-imported.
  imports: {
    dirs: ['types', 'config']
  },

  // سازماندهی پوشه‌ای کامپوننت‌ها بدون پیشوند مسیر:
  // components/ui/WqButton.vue → <WqButton>
  // components/app/AppHeader.vue → <AppHeader>
  components: [{ path: '~/components', pathPrefix: false }],

  app: {
    head: {
      htmlAttrs: {
        lang: 'fa',
        dir: 'rtl'
      },
      title: 'نوبتی',
      titleTemplate: '%s | نوبتی',
      meta: [
        { charset: 'utf-8' },
        // viewport-fit=cover + env(safe-area-inset-*) usage keep the app Capacitor-ready.
        {
          name: 'viewport',
          content:
            'width=device-width, initial-scale=1, viewport-fit=cover'
        },
        {
          name: 'description',
          content:
            'نوبتی — پلتفرم کشف و رزرو آنلاین نوبت از کسب‌وکارها و خدمات.'
        },
        {
          name: 'theme-color',
          media: '(prefers-color-scheme: light)',
          content: '#f6f8fa'
        },
        {
          name: 'theme-color',
          media: '(prefers-color-scheme: dark)',
          content: '#101418'
        }
      ],
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }]
    }
  },

  colorMode: {
    preference: 'light',
    fallback: 'light',
    storageKey: 'wq-color-mode'
  },

  // Icons are bundled locally (@iconify-json/lucide) so the app never depends on
  // the external Iconify API — important for offline / Capacitor packaging.
  icon: {
    provider: 'server',
    serverBundle: 'local',
    fallbackToApi: false
  },

  ui: {
    // فونت (وزیرمتن) را خودمان self-host می‌کنیم؛ ماژول @nuxt/fonts که به
    // سرویس‌های بیرونی وابسته است غیرفعال می‌شود.
    fonts: false
  },

  runtimeConfig: {
    // During SSR, reach the API on the private Docker network. Browsers use
    // the public same-origin /api proxy configured below.
    apiInternalBaseUrl: process.env.NUXT_API_INTERNAL_BASE_URL || '',
    public: {
      /**
       * 'mock'  → in-browser mock repositories (development, no backend needed)
       * 'api'   → real AdonisJS backend
       */
      apiMode,
      apiBaseUrl,
      /** Development-only: deterministic OTP used by the mock auth service. */
      mockOtpCode: process.env.NUXT_PUBLIC_MOCK_OTP_CODE || '1234',
      /**
       * Path for payment return UI. Backend redirects here with opaque `rid`
       * after verifying Zarinpal server-side (`FRONTEND_URL` or `APP_DEEP_LINK_BASE`).
       */
      paymentReturnPath: process.env.NUXT_PUBLIC_PAYMENT_RETURN_PATH || '/payments/return',
      /** Custom URL scheme registered in Android/iOS for deep links (no `://`). */
      appDeepLinkScheme: process.env.NUXT_PUBLIC_APP_DEEP_LINK_SCHEME || 'nobati',
      /** Neshan Maps Web SDK API Key (https://platform.neshan.org) */
      neshanMapKey: process.env.NUXT_PUBLIC_NESHAN_MAP_KEY || '',
    },
  },

  /**
   * Capacitor packages a static site into the WebView.
   * `CAPACITOR_BUILD=1 nuxt generate` flips SSR off so the shell is a pure SPA.
   */
  ssr: process.env.CAPACITOR_BUILD === '1' ? false : true,

  vite: {
    server: {
      allowedHosts: true
    },
    plugins: [
      {
        name: 'neshan-css-relative-assets',
        enforce: 'pre',
        transform(code, id) {
          if (id.includes('@neshan-maps-platform/mapbox-gl') && id.endsWith('.css')) {
            return code.replaceAll('url(assets/', 'url(./assets/')
          }
        }
      }
    ]
  },

  ...(process.env.NODE_ENV === 'production'
    ? {
        routeRules: {
          '/**': {
            headers: {
              'X-Content-Type-Options': 'nosniff',
              'Referrer-Policy': 'strict-origin-when-cross-origin',
              'X-Frame-Options': 'DENY',
              'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
              'Content-Security-Policy':
                "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; worker-src 'self' blob:; connect-src 'self' https: wss:; frame-ancestors 'none'"
            }
          }
        }
      }
    : {})
})
