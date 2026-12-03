import db from '@adonisjs/lucid/services/db'

let cached: boolean | null = null

/** True when PostgreSQL accepts a simple query. */
export async function isDatabaseAvailable(): Promise<boolean> {
  if (cached !== null) return cached
  try {
    await db.rawQuery('SELECT 1')
    cached = true
  } catch {
    cached = false
  }
  return cached
}
