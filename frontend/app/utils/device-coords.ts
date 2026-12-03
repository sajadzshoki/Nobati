/**
 * مختصات اختیاری مرورگر برای nearby.
 * بدون مجوز / خطا ⇒ null (بک‌اند در حالت api لیست خالی صادقانه می‌دهد).
 */
export async function readDeviceCoords(
  timeoutMs = 4_000
): Promise<{ lat: number, lng: number } | null> {
  if (!import.meta.client || typeof navigator === 'undefined' || !navigator.geolocation) {
    return null
  }
  try {
    const position = await new Promise<GeolocationPosition>((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: 60_000
      })
    })
    const lat = position.coords.latitude
    const lng = position.coords.longitude
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
    return { lat, lng }
  }
  catch {
    return null
  }
}
