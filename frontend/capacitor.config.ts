import type { CapacitorConfig } from '@capacitor/cli'

/**
 * Capacitor shell for Waqtino (وقتینو).
 *
 * webDir must match Nuxt static output from `nuxt generate`
 * (`.output/public`). Deep-link scheme `vaqtino://` is registered in the
 * native projects after `cap add`; see README §Capacitor.
 *
 * Cleartext / mixed-content / http scheme are opt-in for local emulator
 * development only (`CAPACITOR_DEV_HTTP=1` or `NODE_ENV=development` when
 * syncing). Release / CI sync must leave these off so the WebView only talks
 * to HTTPS APIs.
 */
const allowDevHttp =
  process.env.CAPACITOR_DEV_HTTP === '1'
  || process.env.CAPACITOR_DEV_HTTP === 'true'
  || process.env.NODE_ENV === 'development'

const config: CapacitorConfig = {
  appId: 'app.vaqtino.mobile',
  appName: 'وقتینو',
  webDir: '.output/public',
  ...(allowDevHttp
    ? {
        server: {
          // Emulator/dev API is plain HTTP (10.0.2.2). Using `http` scheme avoids
          // WebView mixed-content blocks that still fire under https://localhost
          // even with allowMixedContent on some Chromium/WebView builds.
          androidScheme: 'http',
          cleartext: true,
        },
        android: {
          allowMixedContent: true,
        },
      }
    : {
        server: {
          androidScheme: 'https',
          cleartext: false,
        },
        android: {
          allowMixedContent: false,
        },
      }),
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
    },
  },
}

export default config
