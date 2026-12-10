<script setup lang="ts">
/**
 * نقشهٔ تعاملی نشان (Neshan Map) برای بخش «نزدیک شما».
 *
 * - کلید API از `runtimeConfig.public.neshanMapKey` (متغیر `NUXT_PUBLIC_NESHAN_MAP_KEY`) خوانده می‌شود.
 * - فقط در کلاینت بارگذاری می‌شود (SSR-safe)؛ mapbox-gl روی سرور اجرا نمی‌شود.
 * - موقعیت کاربر (نقطهٔ آبی) و پین نزدیک‌ترین کسب‌وکارها را نمایش می‌دهد و با کلیک روی هر پین
 *   کارت اطلاعات + دکمهٔ «مشاهده و رزرو» را باز می‌کند.
 */
import type { BusinessWithDistance } from '~/types/business'
import type { DeviceLocationStatus } from '~/utils/device-coords'

const props = defineProps<{
  businesses: readonly BusinessWithDistance[]
  userCoords: { lat: number, lng: number } | null
  locationStatus: DeviceLocationStatus
}>()

const emit = defineEmits<{
  requestLocation: []
}>()

const config = useRuntimeConfig()
const colorMode = useColorMode()

const neshanMapKey = computed(() => (config.public.neshanMapKey || '').trim())
const hasMapKey = computed(() => neshanMapKey.value.length > 0)
const isDark = computed(() => colorMode.value === 'dark')

const mapContainer = ref<HTMLElement | null>(null)
const mapReady = ref(false)
const mapError = ref(false)

type NeshanModule = typeof import('@neshan-maps-platform/mapbox-gl')
type NeshanSdk = NeshanModule['default']
type MapInstance = InstanceType<NeshanSdk['Map']>
type MarkerInstance = InstanceType<NeshanSdk['Marker']>

let nmp: NeshanSdk | null = null
let map: MapInstance | null = null
let userMarker: MarkerInstance | null = null
let businessMarkers: MarkerInstance[] = []

function formatDistanceLabel(km?: number): string | null {
  if (km === undefined || km === null || !Number.isFinite(km)) return null
  if (km < 1) return `${toFaDigits(Math.round(km * 1000))} متر`
  return `${toFaDigits(km.toFixed(1))} کیلومتر`
}

function clearBusinessMarkers() {
  for (const m of businessMarkers) {
    m.remove()
  }
  businessMarkers = []
}

function buildPopupElement(biz: BusinessWithDistance): HTMLElement {
  const wrap = document.createElement('div')
  wrap.setAttribute('dir', 'rtl')
  wrap.className = 'min-w-44 max-w-56 p-1 text-right font-sans'

  const title = document.createElement('p')
  title.className = 'text-xs font-bold text-slate-900 leading-snug'
  title.textContent = biz.name
  wrap.appendChild(title)

  const meta = document.createElement('p')
  meta.className = 'mt-0.5 text-[11px] text-slate-500'
  const dist = formatDistanceLabel(biz.distanceKm)
  meta.textContent = [biz.address.district, dist ? `${dist} تا شما` : null]
    .filter(Boolean)
    .join(' · ')
  wrap.appendChild(meta)

  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className =
    'mt-2 inline-flex w-full items-center justify-center rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-primary-hover transition-colors cursor-pointer'
  btn.textContent = 'مشاهده و رزرو'
  btn.addEventListener('click', (e) => {
    e.stopPropagation()
    void navigateTo(`/business/${biz.id}`)
  })
  wrap.appendChild(btn)

  return wrap
}

function createBusinessPinElement(index: number): HTMLElement {
  const el = document.createElement('button')
  el.type = 'button'
  el.className =
    'flex size-8 items-center justify-center rounded-full border-2 border-white bg-primary text-xs font-bold text-white shadow-md transition-transform hover:scale-110 focus:outline-none cursor-pointer'
  el.textContent = toFaDigits(index + 1)
  return el
}

function createUserPinElement(): HTMLElement {
  const el = document.createElement('div')
  el.className = 'relative flex size-5 items-center justify-center'
  el.title = 'موقعیت شما'

  const pulse = document.createElement('span')
  pulse.className = 'absolute inset-0 animate-ping rounded-full'
  pulse.style.backgroundColor = 'color-mix(in srgb, var(--wq-primary) 45%, transparent)'
  el.appendChild(pulse)

  const dot = document.createElement('span')
  dot.className = 'relative size-3.5 rounded-full border-2 border-white bg-primary shadow-sm'
  el.appendChild(dot)

  return el
}

function syncMarkersAndViewport() {
  const sdk = nmp
  const currentMap = map
  if (!sdk || !currentMap) return

  // نشانگر موقعیت کاربر
  if (userMarker) {
    userMarker.remove()
    userMarker = null
  }
  if (props.userCoords) {
    const popup = new sdk.Popup({ offset: 14, closeButton: false }).setText('موقعیت فعلی شما')
    userMarker = new sdk.Marker({ element: createUserPinElement() })
      .setLngLat([props.userCoords.lng, props.userCoords.lat])
      .setPopup(popup)
      .addTo(currentMap)
  }

  // نشانگر کسب‌وکارهای نزدیک
  clearBusinessMarkers()
  const bounds = new sdk.LngLatBounds()
  let pointsCount = 0

  if (props.userCoords) {
    bounds.extend([props.userCoords.lng, props.userCoords.lat])
    pointsCount++
  }

  props.businesses.forEach((biz, idx) => {
    const geo = biz.address.geo
    if (!geo) return

    const popup = new sdk.Popup({ offset: 18, closeButton: true })
      .setDOMContent(buildPopupElement(biz))

    const marker = new sdk.Marker({ element: createBusinessPinElement(idx) })
      .setLngLat([geo.lng, geo.lat])
      .setPopup(popup)
      .addTo(currentMap)

    businessMarkers.push(marker)
    bounds.extend([geo.lng, geo.lat])
    pointsCount++
  })

  if (pointsCount >= 2) {
    currentMap.fitBounds(bounds, {
      padding: { top: 44, bottom: 44, left: 40, right: 40 },
      maxZoom: 14,
      duration: 600
    })
  }
  else if (props.userCoords) {
    currentMap.flyTo({
      center: [props.userCoords.lng, props.userCoords.lat],
      zoom: 13,
      duration: 600
    })
  }
}

async function initMap() {
  if (!import.meta.client || !hasMapKey.value || !mapContainer.value || map) return
  try {
    await import('@neshan-maps-platform/mapbox-gl/dist/NeshanMapboxGl.css')
    const mod = await import('@neshan-maps-platform/mapbox-gl')
    const sdk = (mod.default ?? (mod as unknown as NeshanSdk))
    nmp = sdk

    const initialCenter: [number, number] = props.userCoords
      ? [props.userCoords.lng, props.userCoords.lat]
      : [51.389, 35.745]

    map = new sdk.Map({
      mapType: isDark.value ? sdk.Map.mapTypes.neshanVectorNight : sdk.Map.mapTypes.neshanVector,
      container: mapContainer.value,
      center: initialCenter,
      zoom: 12,
      minZoom: 5,
      maxZoom: 19,
      trackResize: true,
      mapKey: neshanMapKey.value,
      poi: false,
      traffic: false,
      poiControllerOptions: { show: false },
      trafficControllerOptions: { show: false },
      mapTypeControllerOptions: { show: false }
    })

    map.addControl(new sdk.NavigationControl({ showCompass: false }), 'top-left')

    map.on('load', () => {
      mapReady.value = true
      syncMarkersAndViewport()
    })

    map.on('error', () => {
      if (!mapReady.value) {
        mapError.value = true
      }
    })

    // برای حالتی که رویداد load قبل از ثبت listener آتش گرفته باشد
    if (map.loaded?.()) {
      mapReady.value = true
      syncMarkersAndViewport()
    }
  }
  catch {
    mapError.value = true
  }
}

onMounted(() => {
  void nextTick(() => {
    void initMap()
  })
})

watch(
  () => [props.businesses, props.userCoords] as const,
  () => {
    syncMarkersAndViewport()
  },
  { deep: true }
)

watch(isDark, (dark) => {
  if (!map || !nmp) return
  try {
    map.setMapType(dark ? nmp.Map.mapTypes.neshanVectorNight : nmp.Map.mapTypes.neshanVector)
  }
  catch {
    // ignore style switch errors if map not yet mounted
  }
})

onBeforeUnmount(() => {
  if (userMarker) {
    userMarker.remove()
    userMarker = null
  }
  clearBusinessMarkers()
  if (map) {
    map.remove()
    map = null
  }
})
</script>

<template>
  <div class="mb-3 overflow-hidden rounded-2xl border border-line bg-surface shadow-xs">
    <!-- نوار وضعیت موقعیت مکانی -->
    <div class="flex items-center justify-between gap-2 border-b border-line-subtle bg-surface-muted/70 px-3 py-2">
      <div class="flex min-w-0 items-center gap-1.5 text-xs">
        <UIcon
          :name="locationStatus === 'granted' ? 'i-lucide-navigation' : locationStatus === 'requesting' ? 'i-lucide-loader-circle' : 'i-lucide-map-pin'"
          class="size-3.5 shrink-0"
          :class="[
            locationStatus === 'granted' ? 'text-primary' : 'text-foreground-muted',
            locationStatus === 'requesting' ? 'animate-spin' : ''
          ]"
        />
        <span class="truncate text-foreground-secondary">
          <template v-if="locationStatus === 'requesting'">در حال دریافت موقعیت مکانی شما...</template>
          <template v-else-if="locationStatus === 'granted'">موقعیت شما فعال شد · نزدیک‌ترین کسب‌وکارها روی نقشه</template>
          <template v-else-if="locationStatus === 'denied'">دسترسی موقعیت رد شد · نمایش محدودهٔ پیش‌فرض تهران</template>
          <template v-else>نمایش نزدیک‌ترین کسب‌وکارها روی نقشه</template>
        </span>
      </div>

      <button
        type="button"
        class="pressable inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-primary hover:border-primary/40"
        :disabled="locationStatus === 'requesting'"
        @click="emit('requestLocation')"
      >
        <UIcon name="i-lucide-locate-fixed" class="size-3" />
        <span>{{ locationStatus === 'granted' ? 'به‌روزرسانی' : 'موقعیت من' }}</span>
      </button>
    </div>

    <!-- بدنهٔ نقشه -->
    <ClientOnly>
      <div class="relative h-60 w-full sm:h-68">
        <!-- حالت نبود API Key یا خطای نقشه -->
        <div
          v-if="!hasMapKey || mapError"
          class="flex size-full flex-col items-center justify-center gap-2 bg-surface-muted px-4 text-center"
        >
          <span class="flex size-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <UIcon name="i-lucide-map" class="size-6" />
          </span>
          <p class="t-body-sm font-medium text-foreground-strong">
            {{ mapError ? 'بارگذاری نقشه نشان ناموفق بود' : 'نقشه نشان آمادهٔ فعال‌سازی است' }}
          </p>
          <p class="t-caption max-w-xs text-foreground-secondary">
            <template v-if="mapError">
              لطفاً اعتبار کلید <code dir="ltr" class="font-mono text-primary">NUXT_PUBLIC_NESHAN_MAP_KEY</code> و اتصال اینترنت را بررسی کنید.
            </template>
            <template v-else>
              کلید وب SDK نشان را در <code dir="ltr" class="font-mono text-primary">NUXT_PUBLIC_NESHAN_MAP_KEY</code> در فایل <code dir="ltr" class="font-mono">.env</code> قرار دهید.
            </template>
          </p>
        </div>

        <!-- کانتینر واقعی نقشه نشان -->
        <div
          v-show="hasMapKey && !mapError"
          ref="mapContainer"
          class="size-full"
        />

        <!-- راهنمای کوتاه روی نقشه -->
        <div
          v-if="hasMapKey && !mapError && businesses.length > 0"
          class="pointer-events-none absolute bottom-2.5 end-2.5 z-10 rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-medium text-foreground-secondary shadow-xs backdrop-blur-xs"
        >
          {{ toFaDigits(businesses.length) }} کسب‌وکار نزدیک روی نقشه
        </div>
      </div>

      <template #fallback>
        <div class="h-60 w-full animate-pulse bg-surface-muted sm:h-68" />
      </template>
    </ClientOnly>
  </div>
</template>
