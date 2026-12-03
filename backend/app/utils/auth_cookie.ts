import type { Request } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import env from '#start/env'

export const AUTH_COOKIE_NAME = 'nobati_access_token'
export const AUTH_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

export type AuthMode = 'bearer' | 'cookie' | 'dual'

export function resolveAuthMode(raw = env.get('AUTH_MODE')): AuthMode {
  if (raw === 'bearer' || raw === 'cookie' || raw === 'dual') return raw
  return 'dual'
}

function isRequestHttps(request?: Request): boolean {
  if (!request) return app.inProduction || env.get('NODE_ENV') === 'production'
  const forwardedProto = request.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase()
  return request.secure() || forwardedProto === 'https'
}

function isCrossSiteOrigin(request?: Request): boolean {
  if (!request) return false
  const origin = request.header('origin')?.trim()
  const host = (request.header('x-forwarded-host') || request.header('host') || '').trim()
  if (!origin || !host) return false
  try {
    const originHost = new URL(origin).host.toLowerCase()
    const requestHost = host.toLowerCase()
    return originHost !== requestHost
  } catch {
    return false
  }
}

export function getAuthCookieOptions(request?: Request) {
  const secure = isRequestHttps(request)
  const crossSiteHttps = secure && isCrossSiteOrigin(request)
  return {
    httpOnly: true,
    sameSite: crossSiteHttps ? ('none' as const) : ('lax' as const),
    secure,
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
