import env from '#start/env'
import { defineConfig } from '@adonisjs/cors'

/**
 * CORS for Nuxt web + Capacitor (custom schemes / localhost bridges).
 * Origins come from env so production never mirrors `*`.
 */
export function resolveCorsOrigin(raw: string | undefined, nodeEnv: string): boolean | string[] {
  const trimmed = raw?.trim()
  if (!trimmed || trimmed === '*') {
    return nodeEnv === 'production' ? false : true
  }
  return trimmed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

const corsConfig = defineConfig({
  enabled: true,
  origin: resolveCorsOrigin(env.get('CORS_ORIGINS'), env.get('NODE_ENV')),
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  headers: true,
  exposeHeaders: [],
  credentials: true,
  maxAge: 90,
})

export default corsConfig
