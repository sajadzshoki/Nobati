/** Geographic helpers — no fabricated distances. */

const EARTH_RADIUS_KM = 6371

export function isValidLatLng(lat: unknown, lng: unknown): lat is number {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180
}

/** Parse query string lat/lng; returns null when missing or invalid. */
export function parseLatLng(latRaw: unknown, lngRaw: unknown): { lat: number; lng: number } | null {
  if (latRaw === undefined || latRaw === null || latRaw === '') return null
  if (lngRaw === undefined || lngRaw === null || lngRaw === '') return null
  const lat = typeof latRaw === 'number' ? latRaw : Number(latRaw)
  const lng = typeof lngRaw === 'number' ? lngRaw : Number(lngRaw)
  if (!isValidLatLng(lat, lng)) return null
  return { lat, lng }
}

/** Haversine distance in kilometres. */
export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}
