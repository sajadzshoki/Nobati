export type DeviceLocationStatus = 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable'

export interface DeviceLocationResult {
  coords: { lat: number, lng: number } | null
  status: Exclude<DeviceLocationStatus, 'idle' | 'requesting'>
}

/**
 * درخواست دسترسی موقعیت مکانی از مرورگر و تفکیک وضعیت رد دسترسی / عدم پشتیبانی.
 */
export async function requestDeviceLocation(
  timeoutMs = 8_000
): Promise<DeviceLocationResult> {
  if (!import.meta.client || typeof navigator === 'undefined' || !navigator.geolocation) {
    return { coords: null, status: 'unavailable' }
  }

  return new Promise<DeviceLocationResult>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude
        const lng = position.coords.longitude
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          resolve({ coords: null, status: 'unavailable' })
          return
        }
        resolve({ coords: { lat, lng }, status: 'granted' })
      },
      (err) => {
        // code 1 = PERMISSION_DENIED
        if (err && err.code === 1) {
          resolve({ coords: null, status: 'denied' })
          return
        }
        resolve({ coords: null, status: 'unavailable' })
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 60_000
      }
    )
  })
}

/**
 * مختصات اختیاری مرورگر برای nearby.
 * بدون مجوز / خطا ⇒ null (بک‌اند در حالت api لیست خالی صادقانه می‌دهد).
 */
export async function readDeviceCoords(
  timeoutMs = 4_000
): Promise<{ lat: number, lng: number } | null> {
  const result = await requestDeviceLocation(timeoutMs)
  return result.coords
}
