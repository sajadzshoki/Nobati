export interface FrontendBuildGuardInput {
  nodeEnv?: string
  capacitorBuild?: string
  capacitorDevHttp?: string
  nuxtSubcommand?: string
  apiMode: string
  apiBaseUrl: string
}

export interface DevBannerState {
  visible: boolean
  mode: 'mock' | 'sandbox' | 'live'
  message: string
}

export function isLocalOrInsecureApiBaseUrl(url: string): boolean {
  const trimmed = url.trim()
  if (!trimmed) return false
  if (trimmed.startsWith('/')) return false
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') return true
    const host = parsed.hostname.toLowerCase()
    return host === 'localhost' || host === '127.0.0.1' || host === '10.0.2.2' || host === '::1'
  }
  catch {
    return true
  }
}

export function assertFrontendBuildConfig(input: FrontendBuildGuardInput): void {
  const isCapacitor = input.capacitorBuild === '1' || input.capacitorBuild === 'true'
  const isDevHttp = input.capacitorDevHttp === '1' || input.capacitorDevHttp === 'true'
  const isBuildCommand =
    input.nuxtSubcommand === 'build' || input.nuxtSubcommand === 'generate'
  const isExplicitProd = input.nodeEnv === 'production' && isBuildCommand

  if (isCapacitor) {
    if (input.apiMode !== 'api') {
      throw new Error(
        'Capacitor build aborted: NUXT_PUBLIC_API_MODE must be "api" when CAPACITOR_BUILD=1.'
      )
    }
    if (!isDevHttp && input.apiBaseUrl.trim() && isLocalOrInsecureApiBaseUrl(input.apiBaseUrl)) {
      throw new Error(
        'Capacitor build aborted: NUXT_PUBLIC_API_BASE_URL must use https:// and must not target localhost/127.0.0.1 (pass CAPACITOR_DEV_HTTP=1 for emulator dev).'
      )
    }
    return
  }

  // Mock mode is valid for standalone demos and does not require an API.
  // Only reject an explicitly configured insecure API URL in production.
  if (
    isExplicitProd
    && input.apiMode === 'api'
    && input.apiBaseUrl.trim()
    && isLocalOrInsecureApiBaseUrl(input.apiBaseUrl)
  ) {
    throw new Error(
      'Production build aborted: NUXT_PUBLIC_API_BASE_URL must use https:// and must not target localhost/127.0.0.1 in production.'
    )
  }
}

export function resolveDevBannerState(apiMode: string, apiBaseUrl: string): DevBannerState {
  if (apiMode !== 'api') {
    return {
      visible: true,
      mode: 'mock',
      message: 'حالت آزمایشی (Mock) فعال است — داده‌ها و کد تأیید ۱۲۳۴ شبیه‌سازی شده‌اند.',
    }
  }

  if (apiBaseUrl.trim() && isLocalOrInsecureApiBaseUrl(apiBaseUrl)) {
    return {
      visible: true,
      mode: 'sandbox',
      message: 'محیط آزمایشی/توسعه متصل به API محلی یا غیرایمن فعال است.',
    }
  }

  return {
    visible: false,
    mode: 'live',
    message: '',
  }
}
