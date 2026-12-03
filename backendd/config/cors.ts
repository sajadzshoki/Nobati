import env from '#start/env'
import { defineConfig } from '@adonisjs/cors'

/**
 * CORS for Nuxt web + Capacitor (custom schemes / localhost bridges).
 * Origins come from env so production never mirrors `*`.
 */
function parseOrigins(): boolean | string[] {
  const raw = env.get('CORS_ORIGINS')
  if (!raw || raw === '*') return true
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

const corsConfig = defineConfig({
  enabled: true,
  origin: parseOrigins(),
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  headers: true,
  exposeHeaders: [],
  credentials: true,
  maxAge: 90,
})

export default corsConfig
