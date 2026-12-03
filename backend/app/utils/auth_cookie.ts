import app from '@adonisjs/core/services/app'
import env from '#start/env'

export const AUTH_COOKIE_NAME = 'nobati_access_token'
export const AUTH_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

export type AuthMode = 'bearer' | 'cookie' | 'dual'

export function resolveAuthMode(raw = env.get('AUTH_MODE')): AuthMode {
  if (raw === 'bearer' || raw === 'cookie' || raw === 'dual') return raw
  return 'dual'
}

export function getAuthCookieOptions() {
  const isProd = app.inProduction || env.get('NODE_ENV') === 'production'
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isProd,
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE_SECONDS,
  }
}

export function resolveAuthorizationHeader(
  mode: AuthMode,
  authorizationHeader: string | undefined,
  cookieToken: unknown
): string | undefined {
  const normalizedBearer =
    typeof authorizationHeader === 'string' && authorizationHeader.trim().length > 0
      ? authorizationHeader.trim()
      : undefined

  if (mode === 'bearer') {
    return normalizedBearer
  }

  const normalizedCookie =
    typeof cookieToken === 'string' && cookieToken.trim().length > 0
      ? `Bearer ${cookieToken.trim()}`
      : undefined

  if (mode === 'cookie') {
    return normalizedCookie
  }

  return normalizedBearer ?? normalizedCookie
}
